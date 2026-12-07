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

	// IP intelligence provider. DB-IP Lite is the default: free, no account,
	// downloaded automatically. MaxMind GeoLite2 and IPinfo are drop-in options.
	var provider ipintel.Provider
	switch name := env("IPINTEL_PROVIDER", "dbip"); name {
	case "none":
		log.Print("ipintel: disabled")
	case "ipinfo":
		provider = &ipintel.IPinfo{Token: os.Getenv("IPINFO_TOKEN")}
	case "maxmind":
		mm, err := ipintel.OpenMMDB("maxmind", os.Getenv("MAXMIND_CITY_DB"), os.Getenv("MAXMIND_ASN_DB"))
		if err != nil {
			log.Fatalf("maxmind: %v", err)
		}
		if !mm.Ready() {
			log.Print("ipintel: set MAXMIND_CITY_DB / MAXMIND_ASN_DB to GeoLite2 .mmdb files")
		}
		provider = mm
	case "dbip":
		db := ipintel.NewMMDB("dbip")
		provider = db
		if city, asn := os.Getenv("DBIP_CITY_DB"), os.Getenv("DBIP_ASN_DB"); city != "" || asn != "" {
			if err := db.Swap(city, asn); err != nil { // manually managed files
				log.Fatalf("dbip: %v", err)
			}
			break
		}
		up := &ipintel.DBIPUpdater{BaseURL: os.Getenv("DBIP_BASE_URL"), Dir: env("IPDB_DIR", "data"), DB: db}
		city, asn := up.Paths()
		_ = db.Swap(existingFile(city), existingFile(asn)) // serve the last download immediately
		if env("DBIP_AUTO_UPDATE", "true") != "false" {
			go func() {
				_, err := up.Update(ctx)
				if err != nil {
					log.Printf("ipintel: DB-IP download failed, will retry: %v", err)
				}
				up.Run(ctx, 24*time.Hour, err)
			}()
		} else if !db.Ready() {
			log.Printf("ipintel: no DB-IP databases in %s and DBIP_AUTO_UPDATE=false", up.Dir)
		}
	default:
		log.Fatalf("ipintel: unknown IPINTEL_PROVIDER %q (dbip, maxmind, ipinfo, none)", name)
	}
	torURL, set := os.LookupEnv("TOR_EXIT_LIST_URL") // set but empty disables the Tor check
	if !set {
		torURL = "https://check.torproject.org/torbulkexitlist"
	}
	tor := ipintel.NewTorList(torURL)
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

func existingFile(p string) string {
	if _, err := os.Stat(p); err == nil {
		return p
	}
	return ""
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
