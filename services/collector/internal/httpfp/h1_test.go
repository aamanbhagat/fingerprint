package httpfp

import "testing"

func TestParseRequest(t *testing.T) {
	raw := "GET /v1/fingerprint HTTP/1.1\r\nHost: fp\r\nUser-Agent: curl/8.5\r\nAccept: */*\r\n\r\nbody"
	line, hs, err := ParseRequest([]byte(raw))
	if err != nil || line != "GET /v1/fingerprint HTTP/1.1" {
		t.Fatal(line, err)
	}
	if len(hs) != 3 || hs[1].Name != "User-Agent" || hs[1].Value != "curl/8.5" {
		t.Errorf("%+v", hs)
	}
	if _, _, err := ParseRequest([]byte("GET / HTTP/1.1\r\nHost")); err != ErrIncomplete {
		t.Error("want incomplete")
	}
}
