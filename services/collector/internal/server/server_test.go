package server

import (
	"context"
	"crypto/ecdsa"
	"crypto/elliptic"
	"crypto/rand"
	"crypto/tls"
	"crypto/x509"
	"crypto/x509/pkix"
	"encoding/json"
	"io"
	"math/big"
	"net"
	"net/http"
	"strings"
	"testing"
	"time"

	"github.com/aamanbhagat/fingerprint/services/collector/internal/ipintel"
)

func testCert(t *testing.T) tls.Certificate {
	key, _ := ecdsa.GenerateKey(elliptic.P256(), rand.Reader)
	tmpl := &x509.Certificate{SerialNumber: big.NewInt(1), Subject: pkix.Name{CommonName: "localhost"},
		IPAddresses: []net.IP{net.ParseIP("127.0.0.1")}, NotBefore: time.Now().Add(-time.Hour), NotAfter: time.Now().Add(time.Hour)}
	der, err := x509.CreateCertificate(rand.Reader, tmpl, tmpl, &key.PublicKey, key)
	if err != nil {
		t.Fatal(err)
	}
	return tls.Certificate{Certificate: [][]byte{der}, PrivateKey: key}
}

func TestFingerprintEndpoint(t *testing.T) {
	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	api := &API{IP: ipintel.NewService(nil, nil), AllowedOrigins: []string{"https://prism.test"}}
	go Serve(ctx, ln, &tls.Config{Certificates: []tls.Certificate{testCert(t)}}, api.Handler(), nil)

	for _, tc := range []struct {
		name  string
		h2    bool
		proto string
	}{{"http2", true, "h2"}, {"http1", false, "http/1.1"}} {
		t.Run(tc.name, func(t *testing.T) {
			tr := &http.Transport{TLSClientConfig: &tls.Config{InsecureSkipVerify: true}, ForceAttemptHTTP2: tc.h2}
			if !tc.h2 {
				tr.TLSNextProto = map[string]func(string, *tls.Conn) http.RoundTripper{}
			}
			req, _ := http.NewRequest("GET", "https://"+ln.Addr().String()+"/v1/fingerprint", nil)
			req.Header.Set("Origin", "https://prism.test")
			req.Header.Set("X-Forwarded-For", "1.2.3.4")
			resp, err := (&http.Client{Transport: tr, Timeout: 5 * time.Second}).Do(req)
			if err != nil {
				t.Fatal(err)
			}
			defer resp.Body.Close()
			if got := resp.Header.Get("Access-Control-Allow-Origin"); got != "https://prism.test" {
				t.Errorf("CORS header = %q", got)
			}
			var fp FingerprintResponse
			if err := json.NewDecoder(resp.Body).Decode(&fp); err != nil {
				t.Fatal(err)
			}
			if fp.Protocol != tc.proto || fp.TLS == nil || !strings.HasPrefix(fp.TLS.JA4, "t13i") || fp.TLS.Family != "go" {
				t.Errorf("unexpected %+v / %+v", fp.Protocol, fp.TLS)
			}
			if fp.IP.IP != "127.0.0.1" {
				t.Errorf("ip = %s", fp.IP.IP)
			}
			if tc.h2 && (fp.HTTP2 == nil || fp.HTTP2.Akamai == "") {
				t.Error("missing HTTP/2 fingerprint")
			}
			if len(fp.ProxyHeaders) != 1 || fp.ProxyHeaders[0] != "X-Forwarded-For" {
				t.Errorf("proxy headers = %v", fp.ProxyHeaders)
			}
			found := false
			for _, h := range fp.Headers {
				if strings.EqualFold(h[0], "x-forwarded-for") {
					found = true
				}
			}
			if !found {
				t.Errorf("ordered headers missing X-Forwarded-For: %v", fp.Headers)
			}
		})
	}
}

func TestPassthroughBySNI(t *testing.T) {
	// Upstream: a plain TLS server that reports the PROXY header it received.
	upLn, _ := net.Listen("tcp", "127.0.0.1:0")
	defer upLn.Close()
	gotHeader := make(chan string, 1)
	go func() {
		c, err := upLn.Accept()
		if err != nil {
			return
		}
		buf := make([]byte, 0, 128)
		one := make([]byte, 1)
		for !strings.HasSuffix(string(buf), "\r\n") {
			if _, err := c.Read(one); err != nil {
				return
			}
			buf = append(buf, one[0])
		}
		gotHeader <- string(buf)
		tc := tls.Server(c, &tls.Config{Certificates: []tls.Certificate{testCert(t)}})
		_ = tc.Handshake()
		_, _ = tc.Write([]byte("upstream"))
		tc.Close()
	}()

	ln, _ := net.Listen("tcp", "127.0.0.1:0")
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	api := &API{IP: ipintel.NewService(nil, nil)}
	router := &Router{Hosts: []string{"fp.example.com"}, Upstream: upLn.Addr().String(), ProxyProtocol: true}
	go Serve(ctx, ln, &tls.Config{Certificates: []tls.Certificate{testCert(t)}}, api.Handler(), router)

	c, err := tls.Dial("tcp", ln.Addr().String(), &tls.Config{ServerName: "www.example.com", InsecureSkipVerify: true})
	if err != nil {
		t.Fatal(err)
	}
	b := make([]byte, 8)
	if _, err := io.ReadFull(c, b); err != nil || string(b) != "upstream" {
		t.Fatalf("got %q %v", b, err)
	}
	if h := <-gotHeader; !strings.HasPrefix(h, "PROXY TCP4 127.0.0.1 127.0.0.1 ") {
		t.Errorf("proxy header %q", h)
	}
	if router.local("fp.example.com") != true || router.local("www.example.com") != false {
		t.Error("routing table")
	}
}
