// Command collector is Prism's network-side fingerprinting service: TLS
// (JA3/JA4), HTTP/2 (Akamai), header order, IP intelligence and DNS-leak tests.
package main

import (
	"context"
	"crypto/ecdsa"
	"crypto/elliptic"
	"crypto/rand"
	"crypto/tls"
	"crypto/x509"
	"crypto/x509/pkix"
	"log"
	"math/big"
	"net"
	"net/http"
	"os"
	"os/signal"
	"strings"
	"syscall"
	"time"

	"golang.org/x/crypto/acme"
	"golang.org/x/crypto/acme/autocert"

	"github.com/aamanbhagat/fingerprint/services/collector/internal/dnsleak"
	"github.com/aamanbhagat/fingerprint/services/collector/internal/ipintel"
	"github.com/aamanbhagat/fingerprint/services/collector/internal/server"
)

func env(key, def string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return def
}

func main() {
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	// IP intelligence provider.
	var provider ipintel.Provider
	switch env("IPINTEL_PROVIDER", "maxmind") {
	case "ipinfo":
		provider = &ipintel.IPinfo{Token: os.Getenv("IPINFO_TOKEN")}
	default:
		city, asn := os.Getenv("MAXMIND_CITY_DB"), os.Getenv("MAXMIND_ASN_DB")
		if city != "" || asn != "" {
			mm, err := ipintel.OpenMaxMind(city, asn)
			if err != nil {
				log.Fatalf("maxmind: %v", err)
			}
			provider = mm
		} else {
			log.Print("ipintel: no MAXMIND_CITY_DB / MAXMIND_ASN_DB set; geolocation disabled")
		}
	}
	tor := ipintel.NewTorList(env("TOR_EXIT_LIST_URL", "https://check.torproject.org/torbulkexitlist"))
	go tor.Run(ctx, 6*time.Hour)
	api := &server.API{
		IP:             ipintel.NewService(provider, tor),
		AllowedOrigins: strings.Split(env("ALLOWED_ORIGINS", "*"), ","),
	}

	// Optional DNS-leak authoritative server.
	if zone := os.Getenv("DNS_LEAK_ZONE"); zone != "" {
		d := dnsleak.New(zone, net.ParseIP(os.Getenv("DNS_ANSWER_IPV4")), net.ParseIP(os.Getenv("DNS_ANSWER_IPV6")))
		api.DNS, api.DNSZone = d, strings.TrimSuffix(zone, ".")
		addr := env("DNS_ADDR", ":53")
		go func() { log.Fatalf("dns: %v", d.ListenAndServe(addr)) }()
		log.Printf("dns leak: serving %s on %s", d.Zone, addr)
	}

	tlsCfg := &tls.Config{MinVersion: tls.VersionTLS10, NextProtos: []string{"h2", "http/1.1"}}
	switch {
	case os.Getenv("AUTOCERT_DOMAINS") != "":
		m := &autocert.Manager{
			Prompt:     autocert.AcceptTOS,
			HostPolicy: autocert.HostWhitelist(strings.Split(os.Getenv("AUTOCERT_DOMAINS"), ",")...),
			Cache:      autocert.DirCache(env("AUTOCERT_CACHE", "/var/lib/prism/certs")),
			Email:      os.Getenv("AUTOCERT_EMAIL"),
		}
		tlsCfg.GetCertificate = m.GetCertificate
		tlsCfg.NextProtos = append(tlsCfg.NextProtos, acme.ALPNProto)
		go func() { log.Print(http.ListenAndServe(env("HTTP_ADDR", ":80"), m.HTTPHandler(nil))) }()
	case os.Getenv("TLS_CERT") != "":
		cert, err := tls.LoadX509KeyPair(os.Getenv("TLS_CERT"), os.Getenv("TLS_KEY"))
		if err != nil {
			log.Fatalf("tls: %v", err)
		}
		tlsCfg.Certificates = []tls.Certificate{cert}
	default:
		log.Print("tls: no certificate configured; using a self-signed development certificate")
		tlsCfg.Certificates = []tls.Certificate{selfSigned()}
	}

	addr := env("LISTEN_ADDR", ":8443")
	ln, err := net.Listen("tcp", addr)
	if err != nil {
		log.Fatal(err)
	}
	log.Printf("collector listening on %s", addr)
	var router *server.Router
	if up := os.Getenv("PASSTHROUGH_UPSTREAM"); up != "" {
		hosts := strings.Split(env("COLLECTOR_HOSTS", os.Getenv("AUTOCERT_DOMAINS")), ",")
		if api.DNSZone != "" {
			hosts = append(hosts, "*."+api.DNSZone)
		}
		router = &server.Router{Hosts: hosts, Upstream: up, ProxyProtocol: os.Getenv("PASSTHROUGH_PROXY_PROTOCOL") != "false"}
		log.Printf("passthrough: TLS for hosts other than %v goes to %s", hosts, up)
	}
	if err := server.Serve(ctx, ln, tlsCfg, api.Handler(), router); err != nil {
		log.Fatal(err)
	}
}

func selfSigned() tls.Certificate {
	key, _ := ecdsa.GenerateKey(elliptic.P256(), rand.Reader)
	tmpl := &x509.Certificate{
		SerialNumber: big.NewInt(time.Now().UnixNano()),
		Subject:      pkix.Name{CommonName: "localhost"},
		DNSNames:     []string{"localhost", "collector"},
		IPAddresses:  []net.IP{net.ParseIP("127.0.0.1"), net.ParseIP("::1")},
		NotBefore:    time.Now().Add(-time.Hour),
		NotAfter:     time.Now().AddDate(1, 0, 0),
		KeyUsage:     x509.KeyUsageDigitalSignature,
		ExtKeyUsage:  []x509.ExtKeyUsage{x509.ExtKeyUsageServerAuth},
	}
	der, _ := x509.CreateCertificate(rand.Reader, tmpl, tmpl, &key.PublicKey, key)
	return tls.Certificate{Certificate: [][]byte{der}, PrivateKey: key}
}
