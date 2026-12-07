package tlsfp

import (
	"crypto/tls"
	"io"
	"net"
	"strings"
	"testing"
	"time"
)

// captureGoClientHello records the ClientHello Go's crypto/tls sends.
func captureGoClientHello(t *testing.T, cfg *tls.Config) []byte {
	t.Helper()
	client, server := net.Pipe()
	go func() {
		c := tls.Client(client, cfg)
		_ = c.SetDeadline(time.Now().Add(2 * time.Second))
		_ = c.Handshake() // will fail, we only need the first flight
		c.Close()
	}()
	_ = server.SetReadDeadline(time.Now().Add(2 * time.Second))
	var buf []byte
	tmp := make([]byte, 4096)
	for {
		n, err := server.Read(tmp)
		buf = append(buf, tmp[:n]...)
		if msg, need, perr := HandshakeFromRecords(buf); perr != nil {
			t.Fatal(perr)
		} else if need == 0 && msg != nil {
			server.Close()
			return msg
		}
		if err == io.EOF || err != nil {
			t.Fatalf("read: %v", err)
		}
	}
}

func TestParseGoClientHello(t *testing.T) {
	msg := captureGoClientHello(t, &tls.Config{ServerName: "fp.example.com", NextProtos: []string{"h2", "http/1.1"}})
	ch, err := ParseHandshake(msg)
	if err != nil {
		t.Fatal(err)
	}
	if ch.ServerName != "fp.example.com" {
		t.Errorf("SNI = %q", ch.ServerName)
	}
	if len(ch.ALPN) != 2 || ch.ALPN[0] != "h2" {
		t.Errorf("ALPN = %v", ch.ALPN)
	}
	if ch.MaxVersion() != 0x0304 {
		t.Errorf("max version = %x", ch.MaxVersion())
	}
	fp := Compute(ch)
	if !strings.HasPrefix(fp.JA4, "t13d") || !strings.Contains(fp.JA4[:10], "h2") {
		t.Errorf("JA4 = %s", fp.JA4)
	}
	if len(strings.Split(fp.JA4, "_")) != 3 || len(fp.JA3Hash) != 32 {
		t.Errorf("bad fingerprint %+v", fp)
	}
	if fp.GREASE {
		t.Error("Go does not send GREASE")
	}
	t.Logf("Go crypto/tls: %s  JA3=%s", fp.JA4, fp.JA3Hash)
}

func TestNoSNIGivesIP(t *testing.T) {
	msg := captureGoClientHello(t, &tls.Config{InsecureSkipVerify: true})
	ch, err := ParseHandshake(msg)
	if err != nil {
		t.Fatal(err)
	}
	if got := ch.JA4(false); got[3] != 'i' || !strings.HasPrefix(got[6:], "00_") && got[8:10] != "00" {
		t.Errorf("JA4 without SNI/ALPN = %s", got)
	}
}

// The JA4_b section of every Chromium browser (well-known value).
func TestChromeCipherHash(t *testing.T) {
	chrome := []uint16{0x2a2a, 0x1301, 0x1302, 0x1303, 0xc02b, 0xc02f, 0xc02c, 0xc030, 0xcca9, 0xcca8, 0xc013, 0xc014, 0x009c, 0x009d, 0x002f, 0x0035}
	ch := &ClientHello{LegacyVersion: 0x0303, CipherSuites: chrome, SupportedVersions: []uint16{0x0304}, ServerName: "x", ALPN: []string{"h2"}}
	ja4 := ch.JA4(false)
	if parts := strings.Split(ja4, "_"); parts[1] != "8daaf6152771" {
		t.Fatalf("cipher hash = %s (ja4 %s)", parts[1], ja4)
	}
	if Family(ja4) != "chromium" {
		t.Error("family")
	}
	if !strings.HasPrefix(ja4, "t13d1500h2_") {
		t.Errorf("JA4_a = %s", ja4)
	}
}

func TestGREASE(t *testing.T) {
	for _, v := range []uint16{0x0a0a, 0x1a1a, 0xfafa} {
		if !IsGREASE(v) {
			t.Errorf("%x should be GREASE", v)
		}
	}
	for _, v := range []uint16{0x0a1a, 0x1301, 0x0000} {
		if IsGREASE(v) {
			t.Errorf("%x is not GREASE", v)
		}
	}
}

func TestHandshakeAcrossRecords(t *testing.T) {
	msg := captureGoClientHello(t, &tls.Config{ServerName: "a.b"})
	// Split the handshake into two TLS records.
	half := len(msg) / 2
	rec := func(p []byte) []byte {
		return append([]byte{0x16, 0x03, 0x01, byte(len(p) >> 8), byte(len(p))}, p...)
	}
	buf := append(rec(msg[:half]), rec(msg[half:])...)
	got, need, err := HandshakeFromRecords(buf[:10])
	if err != nil || need == 0 || got != nil {
		t.Fatalf("partial: %v %d", err, need)
	}
	got, need, err = HandshakeFromRecords(buf)
	if err != nil || need != 0 || string(got) != string(msg) {
		t.Fatalf("reassembly failed: %v %d", err, need)
	}
}
