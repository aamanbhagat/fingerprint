package server

import (
	"bytes"
	"context"
	"crypto/tls"
	"errors"
	"io"
	"log"
	"net"
	"sync"
	"time"

	"github.com/aamanbhagat/fingerprint/services/collector/internal/tlsfp"
)

const maxHello = 64 << 10   // ClientHellos with post-quantum keys are ~2 KB; cap generously
const maxCapture = 64 << 10 // plaintext bytes recorded per connection

// ConnInfo is what we learn about a connection before HTTP handling starts.
type ConnInfo struct {
	Hello    *tlsfp.ClientHello
	Protocol string // negotiated ALPN
	rec      *recorder
}

// Captured returns the first plaintext bytes the client sent.
func (ci *ConnInfo) Captured() []byte {
	if ci == nil || ci.rec == nil {
		return nil
	}
	return ci.rec.bytes()
}

type ctxKey struct{}

func withConnInfo(ctx context.Context, ci *ConnInfo) context.Context {
	return context.WithValue(ctx, ctxKey{}, ci)
}

// ConnInfoFrom returns the ConnInfo for a request context, if any.
func ConnInfoFrom(ctx context.Context) *ConnInfo {
	ci, _ := ctx.Value(ctxKey{}).(*ConnInfo)
	return ci
}

// replayConn returns buffered bytes before reading from the underlying conn.
type replayConn struct {
	net.Conn
	buf *bytes.Reader
}

func (c *replayConn) Read(p []byte) (int, error) {
	if c.buf.Len() > 0 {
		return c.buf.Read(p)
	}
	return c.Conn.Read(p)
}

// peekClientHello reads (without consuming) the ClientHello at the start of conn.
func peekClientHello(conn net.Conn) (net.Conn, *tlsfp.ClientHello, error) {
	_ = conn.SetReadDeadline(time.Now().Add(10 * time.Second))
	defer conn.SetReadDeadline(time.Time{})
	var buf []byte
	need := 5
	for {
		chunk := make([]byte, need)
		if _, err := io.ReadFull(conn, chunk); err != nil {
			return nil, nil, err
		}
		buf = append(buf, chunk...)
		msg, n, err := tlsfp.HandshakeFromRecords(buf)
		if err != nil {
			return &replayConn{conn, bytes.NewReader(buf)}, nil, err
		}
		if n == 0 {
			ch, err := tlsfp.ParseHandshake(msg)
			return &replayConn{conn, bytes.NewReader(buf)}, ch, err
		}
		if len(buf)+n > maxHello {
			return nil, nil, errors.New("ClientHello too large")
		}
		need = n
	}
}

// recorder captures the first maxCapture plaintext bytes read from a conn.
type recorder struct {
	net.Conn
	mu  sync.Mutex
	buf []byte
}

func (r *recorder) Read(p []byte) (int, error) {
	n, err := r.Conn.Read(p)
	if n > 0 {
		r.mu.Lock()
		if room := maxCapture - len(r.buf); room > 0 {
			if n < room {
				room = n
			}
			r.buf = append(r.buf, p[:room]...)
		}
		r.mu.Unlock()
	}
	return n, err
}

func (r *recorder) bytes() []byte {
	r.mu.Lock()
	defer r.mu.Unlock()
	return append([]byte(nil), r.buf...)
}

// fpConn is handed to net/http for HTTP/1.x connections and carries ConnInfo.
type fpConn struct {
	*recorder
	info *ConnInfo
}

// chanListener feeds already-handshaked connections to http.Server.Serve.
type chanListener struct {
	addr   net.Addr
	ch     chan net.Conn
	once   sync.Once
	closed chan struct{}
}

func newChanListener(addr net.Addr) *chanListener {
	return &chanListener{addr: addr, ch: make(chan net.Conn), closed: make(chan struct{})}
}

func (l *chanListener) Accept() (net.Conn, error) {
	select {
	case c := <-l.ch:
		return c, nil
	case <-l.closed:
		return nil, net.ErrClosed
	}
}

func (l *chanListener) Close() error {
	l.once.Do(func() { close(l.closed) })
	return nil
}

func (l *chanListener) Addr() net.Addr { return l.addr }

// handshake performs the TLS handshake, keeping the ClientHello we peeked.
// It returns (nil, nil, nil) when the connection was handed to the router's upstream.
func handshake(raw net.Conn, cfg *tls.Config, router *Router) (*tls.Conn, *tlsfp.ClientHello, error) {
	conn, hello, err := peekClientHello(raw)
	if conn == nil {
		return nil, nil, err
	}
	if err != nil {
		log.Printf("clienthello parse from %s: %v", raw.RemoteAddr(), err)
	}
	if hello != nil && !router.local(hello.ServerName) {
		router.passthrough(raw, conn)
		return nil, nil, nil
	}
	tc := tls.Server(conn, cfg)
	_ = tc.SetDeadline(time.Now().Add(15 * time.Second))
	if err := tc.Handshake(); err != nil {
		return nil, nil, err
	}
	_ = tc.SetDeadline(time.Time{})
	return tc, hello, nil
}
