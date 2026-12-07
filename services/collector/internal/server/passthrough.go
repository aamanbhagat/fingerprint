package server

import (
	"fmt"
	"io"
	"log"
	"net"
	"strings"
	"time"
)

// Router decides whether a connection is for the collector or should be
// passed through, still encrypted, to another TLS server (for example the
// website's reverse proxy) on the same port.
type Router struct {
	// Hosts served by the collector itself. Matching is exact or by "*." suffix.
	Hosts []string
	// Upstream receives every other connection, e.g. "caddy:443". Empty disables passthrough.
	Upstream string
	// ProxyProtocol prepends a PROXY v1 header so the upstream learns the client IP.
	ProxyProtocol bool
}

func (r *Router) local(sni string) bool {
	if r == nil || r.Upstream == "" || sni == "" && len(r.Hosts) == 0 {
		return true
	}
	sni = strings.ToLower(sni)
	for _, h := range r.Hosts {
		h = strings.ToLower(strings.TrimSpace(h))
		if h == sni || (strings.HasPrefix(h, "*.") && strings.HasSuffix(sni, h[1:])) {
			return true
		}
	}
	return false
}

// proxyHeader builds a PROXY protocol v1 line for conn.
func proxyHeader(conn net.Conn) string {
	src, ok1 := conn.RemoteAddr().(*net.TCPAddr)
	dst, ok2 := conn.LocalAddr().(*net.TCPAddr)
	if !ok1 || !ok2 {
		return "PROXY UNKNOWN\r\n"
	}
	fam := "TCP4"
	if src.IP.To4() == nil {
		fam = "TCP6"
	}
	return fmt.Sprintf("PROXY %s %s %s %d %d\r\n", fam, src.IP, dst.IP, src.Port, dst.Port)
}

// passthrough pipes conn (with its replayed ClientHello) to the upstream.
func (r *Router) passthrough(client net.Conn, replay net.Conn) {
	defer client.Close()
	up, err := net.DialTimeout("tcp", r.Upstream, 5*time.Second)
	if err != nil {
		log.Printf("passthrough dial %s: %v", r.Upstream, err)
		return
	}
	defer up.Close()
	if r.ProxyProtocol {
		if _, err := io.WriteString(up, proxyHeader(client)); err != nil {
			return
		}
	}
	done := make(chan struct{}, 2)
	go func() { _, _ = io.Copy(up, replay); done <- struct{}{} }()
	go func() { _, _ = io.Copy(client, up); done <- struct{}{} }()
	<-done
}
