package h2fp

import (
	"bytes"
	"testing"

	"golang.org/x/net/http2"
	"golang.org/x/net/http2/hpack"
)

// chromeLike builds the opening flight a Chromium browser sends.
func chromeLike(t *testing.T) []byte {
	var buf bytes.Buffer
	buf.WriteString(Preface)
	fr := http2.NewFramer(&buf, nil)
	_ = fr.WriteSettings(
		http2.Setting{ID: 1, Val: 65536},
		http2.Setting{ID: 2, Val: 0},
		http2.Setting{ID: 4, Val: 6291456},
		http2.Setting{ID: 6, Val: 262144},
	)
	_ = fr.WriteWindowUpdate(0, 15663105)
	var hb bytes.Buffer
	enc := hpack.NewEncoder(&hb)
	for _, f := range [][2]string{
		{":method", "GET"}, {":authority", "fp.example.com"}, {":scheme", "https"}, {":path", "/v1/fingerprint"},
		{"sec-ch-ua", `"Chromium";v="131"`}, {"user-agent", "Mozilla/5.0"}, {"accept-language", "en-US,en;q=0.9"},
	} {
		_ = enc.WriteField(hpack.HeaderField{Name: f[0], Value: f[1]})
	}
	// Split across HEADERS + CONTINUATION to exercise reassembly.
	block := hb.Bytes()
	_ = fr.WriteHeaders(http2.HeadersFrameParam{
		StreamID: 1, BlockFragment: block[:10], EndStream: true, EndHeaders: false,
		Priority: http2.PriorityParam{StreamDep: 0, Exclusive: true, Weight: 255},
	})
	_ = fr.WriteContinuation(1, true, block[10:])
	return buf.Bytes()
}

func TestChromeFingerprint(t *testing.T) {
	fp, err := Parse(chromeLike(t))
	if err != nil {
		t.Fatal(err)
	}
	want := "1:65536;2:0;4:6291456;6:262144|15663105|0|m,a,s,p"
	if fp.Akamai != want {
		t.Errorf("akamai = %q, want %q", fp.Akamai, want)
	}
	if fp.Family != "chromium" {
		t.Errorf("family = %q", fp.Family)
	}
	if len(fp.Headers) != 3 || fp.Headers[1].Name != "user-agent" {
		t.Errorf("headers = %+v", fp.Headers)
	}
}

func TestIncomplete(t *testing.T) {
	full := chromeLike(t)
	if _, err := Parse(full[:len(full)-3]); err != ErrIncomplete {
		t.Errorf("want ErrIncomplete, got %v", err)
	}
	if _, err := Parse([]byte("GET / HTTP/1.1\r\n")); err == nil {
		t.Error("expected preface error")
	}
}

func TestFamily(t *testing.T) {
	if Family("m,s,a,p", 1048510465) != "" { // curl
		t.Error("curl must not be classified as Safari")
	}
	if Family("m,s,a,p", 10420225) != "safari" || Family("m,p,a,s", 12517377) != "firefox" {
		t.Error("family table")
	}
}
