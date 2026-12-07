// Package httpfp extracts ordered, case-preserved headers from a raw HTTP/1.x request.
package httpfp

import (
	"bytes"
	"errors"
	"strings"
)

// Header is an ordered header field with its original casing.
type Header struct{ Name, Value string }

var ErrIncomplete = errors.New("httpfp: request headers incomplete")

// ParseRequest returns the request line and headers of the first request in b.
func ParseRequest(b []byte) (requestLine string, headers []Header, err error) {
	end := bytes.Index(b, []byte("\r\n\r\n"))
	if end < 0 {
		return "", nil, ErrIncomplete
	}
	lines := strings.Split(string(b[:end]), "\r\n")
	requestLine = lines[0]
	for _, l := range lines[1:] {
		i := strings.IndexByte(l, ':')
		if i <= 0 {
			continue
		}
		headers = append(headers, Header{Name: l[:i], Value: strings.TrimSpace(l[i+1:])})
	}
	return requestLine, headers, nil
}
