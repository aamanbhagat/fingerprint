// Package server terminates TLS itself so it can fingerprint the raw
// ClientHello and the first HTTP/2 frames, then serves the collector API.
package server

import (
	"context"
	"crypto/tls"
	"errors"
	"log"
	"net"
	"net/http"
	"time"

	"golang.org/x/net/http2"
)

// Serve accepts TLS connections on ln until ctx is cancelled.
// router may be nil (serve every connection locally).
func Serve(ctx context.Context, ln net.Listener, tlsCfg *tls.Config, handler http.Handler, router *Router) error {
	cfg := tlsCfg.Clone()
	if len(cfg.NextProtos) == 0 {
		cfg.NextProtos = []string{"h2", "http/1.1"}
	}
	h1 := &http.Server{
		Handler:           handler,
		ReadHeaderTimeout: 10 * time.Second,
		IdleTimeout:       60 * time.Second,
		ConnContext: func(ctx context.Context, c net.Conn) context.Context {
			if fc, ok := c.(*fpConn); ok {
				return withConnInfo(ctx, fc.info)
			}
			return ctx
		},
	}
	h2s := &http2.Server{IdleTimeout: 60 * time.Second}
	cl := newChanListener(ln.Addr())
	go func() { _ = h1.Serve(cl) }()
	go func() {
		<-ctx.Done()
		_ = ln.Close()
		_ = cl.Close()
		sctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer cancel()
		_ = h1.Shutdown(sctx)
	}()

	for {
		raw, err := ln.Accept()
		if err != nil {
			if errors.Is(err, net.ErrClosed) || ctx.Err() != nil {
				return nil
			}
			log.Printf("accept: %v", err)
			time.Sleep(50 * time.Millisecond)
			continue
		}
		go func() {
			tc, hello, err := handshake(raw, cfg, router)
			if err != nil {
				raw.Close()
				return
			}
			if tc == nil {
				return // passed through to the upstream
			}
			proto := tc.ConnectionState().NegotiatedProtocol
			rec := &recorder{Conn: tc}
			info := &ConnInfo{Hello: hello, Protocol: proto, rec: rec}
			switch proto {
			case "h2":
				h2s.ServeConn(rec, &http2.ServeConnOpts{
					Context:    withConnInfo(ctx, info),
					BaseConfig: h1,
					Handler:    handler,
				})
			case "acme-tls/1":
				tc.Close() // TLS-ALPN-01 challenge already answered during the handshake
			default:
				if info.Protocol == "" {
					info.Protocol = "http/1.1"
				}
				select {
				case cl.ch <- &fpConn{recorder: rec, info: info}:
				case <-ctx.Done():
					tc.Close()
				}
			}
		}()
	}
}
