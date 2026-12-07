package server

import (
	"encoding/json"
	"net"
	"net/http"
	"sort"
	"strings"

	"github.com/aamanbhagat/fingerprint/services/collector/internal/dnsleak"
	"github.com/aamanbhagat/fingerprint/services/collector/internal/h2fp"
	"github.com/aamanbhagat/fingerprint/services/collector/internal/httpfp"
	"github.com/aamanbhagat/fingerprint/services/collector/internal/ipintel"
	"github.com/aamanbhagat/fingerprint/services/collector/internal/tlsfp"
)

// API serves the collector endpoints.
type API struct {
	IP             *ipintel.Service
	DNS            *dnsleak.Server // nil when the DNS-leak test is disabled
	DNSZone        string          // public zone name reported to clients
	AllowedOrigins []string        // "*" allows any origin
}

// FingerprintResponse is the /v1/fingerprint payload.
type FingerprintResponse struct {
	IP           ipintel.Info       `json:"ip"`
	Protocol     string             `json:"protocol"`
	TLS          *tlsfp.Fingerprint `json:"tls,omitempty"`
	HTTP2        *h2fp.Fingerprint  `json:"http2,omitempty"`
	Headers      [][2]string        `json:"headers"`
	HeaderOrder  []string           `json:"headerOrder"`
	ProxyHeaders []string           `json:"proxyHeaders"`
	DNSLeakZone  string             `json:"dnsLeakZone,omitempty"`
}

var proxyHeaderNames = []string{
	"Via", "X-Forwarded-For", "Forwarded", "X-Real-Ip", "X-Forwarded-Host", "X-Forwarded-Proto",
	"Client-Ip", "X-Client-Ip", "X-Proxy-Id", "Proxy-Connection", "X-Bluecoat-Via", "X-Originating-Ip",
}

func (a *API) Handler() http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /healthz", func(w http.ResponseWriter, r *http.Request) { _, _ = w.Write([]byte("ok")) })
	mux.HandleFunc("GET /v1/fingerprint", a.fingerprint)
	mux.HandleFunc("GET /v1/dns/{token}", a.dnsHits)
	mux.HandleFunc("GET /", func(w http.ResponseWriter, r *http.Request) {
		// DNS-leak probes land here (https://<token>.<zone>/); answer cheaply.
		if r.URL.Path == "/" {
			w.Header().Set("Content-Type", "text/plain")
			_, _ = w.Write([]byte("Prism collector. See /v1/fingerprint\n"))
			return
		}
		http.NotFound(w, r)
	})
	return a.cors(mux)
}

func (a *API) cors(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		origin := r.Header.Get("Origin")
		if origin != "" && a.originAllowed(origin) {
			w.Header().Set("Access-Control-Allow-Origin", origin)
			w.Header().Set("Access-Control-Allow-Methods", "GET, OPTIONS")
			w.Header().Set("Access-Control-Max-Age", "600")
			w.Header().Add("Vary", "Origin")
		}
		w.Header().Set("Cache-Control", "no-store")
		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusNoContent)
			return
		}
		next.ServeHTTP(w, r)
	})
}

func (a *API) originAllowed(origin string) bool {
	for _, o := range a.AllowedOrigins {
		if o == "*" || strings.EqualFold(o, origin) {
			return true
		}
	}
	return false
}

func remoteIP(r *http.Request) string {
	host, _, err := net.SplitHostPort(r.RemoteAddr)
	if err != nil {
		return r.RemoteAddr
	}
	return host
}

func (a *API) fingerprint(w http.ResponseWriter, r *http.Request) {
	ci := ConnInfoFrom(r.Context())
	resp := FingerprintResponse{
		IP:          a.IP.Lookup(remoteIP(r)),
		Protocol:    r.Proto,
		DNSLeakZone: a.DNSZone,
	}
	if ci != nil {
		resp.Protocol = ci.Protocol
		if ci.Hello != nil {
			fp := tlsfp.Compute(ci.Hello)
			resp.TLS = &fp
		}
		raw := ci.Captured()
		if ci.Protocol == "h2" {
			if fp, err := h2fp.Parse(raw); err == nil {
				resp.HTTP2 = fp
				for _, h := range fp.Headers {
					resp.Headers = append(resp.Headers, [2]string{h.Name, h.Value})
				}
			}
		} else if _, hs, err := httpfp.ParseRequest(raw); err == nil {
			for _, h := range hs {
				resp.Headers = append(resp.Headers, [2]string{h.Name, h.Value})
			}
		}
	}
	if len(resp.Headers) == 0 { // fall back to Go's (unordered) view
		keys := make([]string, 0, len(r.Header))
		for k := range r.Header {
			keys = append(keys, k)
		}
		sort.Strings(keys)
		for _, k := range keys {
			resp.Headers = append(resp.Headers, [2]string{strings.ToLower(k), strings.Join(r.Header[k], ", ")})
		}
	}
	resp.HeaderOrder = make([]string, len(resp.Headers))
	for i, h := range resp.Headers {
		resp.HeaderOrder[i] = h[0]
	}
	resp.ProxyHeaders = []string{}
	for _, name := range proxyHeaderNames {
		if r.Header.Get(name) != "" {
			resp.ProxyHeaders = append(resp.ProxyHeaders, name)
		}
	}
	writeJSON(w, resp)
}

type resolverInfo struct {
	IP          string `json:"ip"`
	ECS         string `json:"ecs,omitempty"`
	Country     string `json:"country,omitempty"`
	CountryCode string `json:"countryCode,omitempty"`
	ASN         uint   `json:"asn,omitempty"`
	Org         string `json:"org,omitempty"`
}

func (a *API) dnsHits(w http.ResponseWriter, r *http.Request) {
	if a.DNS == nil {
		http.Error(w, `{"error":"dns leak test disabled"}`, http.StatusNotFound)
		return
	}
	out := []resolverInfo{}
	for _, h := range a.DNS.Hits(r.PathValue("token")) {
		info := a.IP.Lookup(h.IP)
		out = append(out, resolverInfo{IP: h.IP, ECS: h.ECS, Country: info.Country, CountryCode: info.CountryCode, ASN: info.ASN, Org: info.Org})
	}
	writeJSON(w, map[string]any{"resolvers": out})
}

func writeJSON(w http.ResponseWriter, v any) {
	w.Header().Set("Content-Type", "application/json")
	enc := json.NewEncoder(w)
	enc.SetIndent("", "  ")
	_ = enc.Encode(v)
}
