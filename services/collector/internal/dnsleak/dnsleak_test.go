package dnsleak

import (
	"net"
	"testing"
	"time"

	"github.com/miekg/dns"
)

func TestRecordsResolvers(t *testing.T) {
	s := New("dns.test", net.ParseIP("192.0.2.1"), nil)
	pc, err := net.ListenPacket("udp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	srv := &dns.Server{PacketConn: pc, Handler: s}
	go srv.ActivateAndServe()
	defer srv.Shutdown()
	time.Sleep(50 * time.Millisecond)

	c := new(dns.Client)
	m := new(dns.Msg)
	m.SetQuestion("AbC123.dns.test.", dns.TypeA)
	r, _, err := c.Exchange(m, pc.LocalAddr().String())
	if err != nil {
		t.Fatal(err)
	}
	if len(r.Answer) != 1 || r.Answer[0].(*dns.A).A.String() != "192.0.2.1" || !r.Authoritative {
		t.Fatalf("answer: %v", r)
	}
	hits := s.Hits("abc123")
	if len(hits) != 1 || hits[0].IP != "127.0.0.1" {
		t.Fatalf("hits: %+v", hits)
	}

	m.SetQuestion("example.com.", dns.TypeA)
	r, _, _ = c.Exchange(m, pc.LocalAddr().String())
	if r.Rcode != dns.RcodeRefused {
		t.Errorf("out-of-zone rcode %d", r.Rcode)
	}
}

func TestToken(t *testing.T) {
	s := New("dns.example.com", nil, nil)
	for in, want := range map[string]string{
		"tok.dns.example.com.":   "tok",
		"a.tok.dns.example.com":  "tok",
		"dns.example.com.":       "",
		"tok.other.example.com.": "",
	} {
		if got := s.Token(in); got != want {
			t.Errorf("Token(%q) = %q, want %q", in, got, want)
		}
	}
}
