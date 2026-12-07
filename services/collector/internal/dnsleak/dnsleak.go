// Package dnsleak runs an authoritative DNS server for a test zone and records
// which recursive resolvers look up each random token, revealing the visitor's
// real DNS path even when HTTP traffic goes through a VPN or proxy.
package dnsleak

import (
	"net"
	"strings"
	"sync"
	"time"

	"github.com/miekg/dns"
)

// Hit is one resolver that asked about a token.
type Hit struct {
	IP  string `json:"ip"`
	ECS string `json:"ecs,omitempty"` // EDNS Client Subnet, when the resolver forwards it
}

type entry struct {
	hits map[string]Hit
	at   time.Time
}

// Server answers queries for *.Zone and remembers which resolver asked.
type Server struct {
	Zone     string // fully-qualified, e.g. "dns.example.com."
	AnswerV4 net.IP
	AnswerV6 net.IP
	TTL      time.Duration

	mu     sync.Mutex
	tokens map[string]*entry
}

func New(zone string, v4, v6 net.IP) *Server {
	return &Server{Zone: dns.Fqdn(strings.ToLower(zone)), AnswerV4: v4, AnswerV6: v6, TTL: 5 * time.Minute, tokens: map[string]*entry{}}
}

// Token returns the token label for a query name inside the zone, or "".
func (s *Server) Token(name string) string {
	name = strings.ToLower(dns.Fqdn(name))
	if !strings.HasSuffix(name, "."+s.Zone) {
		return ""
	}
	rest := strings.TrimSuffix(name, "."+s.Zone)
	labels := strings.Split(rest, ".")
	return labels[len(labels)-1]
}

func (s *Server) record(token string, h Hit) {
	s.mu.Lock()
	defer s.mu.Unlock()
	e, ok := s.tokens[token]
	if !ok {
		e = &entry{hits: map[string]Hit{}, at: time.Now()}
		s.tokens[token] = e
	}
	e.hits[h.IP] = h
	if len(s.tokens) > 50000 {
		s.gcLocked()
	}
}

func (s *Server) gcLocked() {
	for k, e := range s.tokens {
		if time.Since(e.at) > s.TTL {
			delete(s.tokens, k)
		}
	}
}

// Hits returns the resolvers that queried token.
func (s *Server) Hits(token string) []Hit {
	s.mu.Lock()
	defer s.mu.Unlock()
	e, ok := s.tokens[strings.ToLower(token)]
	if !ok || time.Since(e.at) > s.TTL {
		return nil
	}
	out := make([]Hit, 0, len(e.hits))
	for _, h := range e.hits {
		out = append(out, h)
	}
	return out
}

// ServeDNS implements dns.Handler.
func (s *Server) ServeDNS(w dns.ResponseWriter, req *dns.Msg) {
	m := new(dns.Msg)
	m.SetReply(req)
	m.Authoritative = true
	if len(req.Question) == 0 {
		_ = w.WriteMsg(m)
		return
	}
	q := req.Question[0]
	name := strings.ToLower(q.Name)
	if name != s.Zone && !strings.HasSuffix(name, "."+s.Zone) {
		m.Rcode = dns.RcodeRefused
		_ = w.WriteMsg(m)
		return
	}
	if tok := s.Token(name); tok != "" {
		host, _, _ := net.SplitHostPort(w.RemoteAddr().String())
		hit := Hit{IP: host}
		if opt := req.IsEdns0(); opt != nil {
			for _, o := range opt.Option {
				if ecs, ok := o.(*dns.EDNS0_SUBNET); ok {
					hit.ECS = ecs.Address.String()
				}
			}
		}
		s.record(tok, hit)
	}
	hdr := func(t uint16) dns.RR_Header {
		return dns.RR_Header{Name: q.Name, Rrtype: t, Class: dns.ClassINET, Ttl: 0}
	}
	switch q.Qtype {
	case dns.TypeA:
		if s.AnswerV4 != nil {
			m.Answer = append(m.Answer, &dns.A{Hdr: hdr(dns.TypeA), A: s.AnswerV4})
		}
	case dns.TypeAAAA:
		if s.AnswerV6 != nil {
			m.Answer = append(m.Answer, &dns.AAAA{Hdr: hdr(dns.TypeAAAA), AAAA: s.AnswerV6})
		}
	case dns.TypeSOA:
		m.Answer = append(m.Answer, s.soa())
	}
	if len(m.Answer) == 0 {
		m.Ns = append(m.Ns, s.soa())
	}
	_ = w.WriteMsg(m)
}

func (s *Server) soa() dns.RR {
	return &dns.SOA{
		Hdr:     dns.RR_Header{Name: s.Zone, Rrtype: dns.TypeSOA, Class: dns.ClassINET, Ttl: 60},
		Ns:      "ns." + s.Zone,
		Mbox:    "hostmaster." + s.Zone,
		Serial:  1,
		Refresh: 3600, Retry: 600, Expire: 86400, Minttl: 0,
	}
}

// ListenAndServe serves UDP and TCP on addr until one fails.
func (s *Server) ListenAndServe(addr string) error {
	errc := make(chan error, 2)
	for _, netw := range []string{"udp", "tcp"} {
		srv := &dns.Server{Addr: addr, Net: netw, Handler: s}
		go func() { errc <- srv.ListenAndServe() }()
	}
	return <-errc
}
