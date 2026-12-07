// Package h2fp derives the Akamai-style HTTP/2 fingerprint from the first
// bytes a client sends on an HTTP/2 connection.
package h2fp

import (
	"bytes"
	"crypto/md5"
	"encoding/binary"
	"encoding/hex"
	"errors"
	"fmt"
	"strconv"
	"strings"

	"golang.org/x/net/http2/hpack"
)

// Preface is the fixed HTTP/2 client connection preface.
const Preface = "PRI * HTTP/2.0\r\n\r\nSM\r\n\r\n"

const (
	frameHeaders      = 0x1
	framePriority     = 0x2
	frameSettings     = 0x4
	frameWindowUpdate = 0x8
	frameContinuation = 0x9

	flagAck        = 0x1
	flagEndHeaders = 0x4
	flagPadded     = 0x8
	flagPriority   = 0x20
)

// Header is an ordered header field.
type Header struct{ Name, Value string }

// Fingerprint is the JSON shape returned to the browser.
type Fingerprint struct {
	Akamai            string      `json:"akamai"`
	AkamaiHash        string      `json:"akamaiHash"`
	Settings          [][2]uint32 `json:"settings"`
	WindowUpdate      uint32      `json:"windowUpdate"`
	PriorityFrames    int         `json:"priorityFrames"`
	PseudoHeaderOrder []string    `json:"pseudoHeaderOrder"`
	Family            string      `json:"family,omitempty"`
	// Headers of the first request on the connection, in wire order.
	Headers []Header `json:"-"`
}

var ErrIncomplete = errors.New("h2fp: first HEADERS frame not received yet")

// Parse reads the preface and frames up to the end of the first header block.
func Parse(b []byte) (*Fingerprint, error) {
	if !bytes.HasPrefix(b, []byte(Preface)) {
		return nil, errors.New("h2fp: missing HTTP/2 preface")
	}
	b = b[len(Preface):]
	fp := &Fingerprint{}
	var priorities []string
	var block []byte
	inHeaders := false
	for {
		if len(b) < 9 {
			return nil, ErrIncomplete
		}
		length := int(b[0])<<16 | int(b[1])<<8 | int(b[2])
		typ, flags := b[3], b[4]
		stream := binary.BigEndian.Uint32(b[5:9]) & 0x7fffffff
		if len(b) < 9+length {
			return nil, ErrIncomplete
		}
		p := b[9 : 9+length]
		b = b[9+length:]
		switch {
		case typ == frameSettings && flags&flagAck == 0 && !inHeaders:
			for i := 0; i+6 <= len(p); i += 6 {
				fp.Settings = append(fp.Settings, [2]uint32{uint32(binary.BigEndian.Uint16(p[i:])), binary.BigEndian.Uint32(p[i+2:])})
			}
		case typ == frameWindowUpdate && stream == 0 && len(p) >= 4 && fp.WindowUpdate == 0:
			fp.WindowUpdate = binary.BigEndian.Uint32(p) & 0x7fffffff
		case typ == framePriority && len(p) >= 5:
			dep := binary.BigEndian.Uint32(p)
			excl := dep >> 31
			priorities = append(priorities, fmt.Sprintf("%d:%d:%d:%d", stream, excl, dep&0x7fffffff, int(p[4])+1))
		case typ == frameHeaders:
			if flags&flagPadded != 0 && len(p) > 0 {
				pad := int(p[0])
				if 1+pad > len(p) {
					return nil, errors.New("h2fp: bad padding")
				}
				p = p[1 : len(p)-pad]
			}
			if flags&flagPriority != 0 && len(p) >= 5 {
				p = p[5:]
			}
			block = append(block, p...)
			inHeaders = flags&flagEndHeaders == 0
			if !inHeaders {
				return finish(fp, priorities, block)
			}
		case typ == frameContinuation && inHeaders:
			block = append(block, p...)
			if flags&flagEndHeaders != 0 {
				return finish(fp, priorities, block)
			}
		}
	}
}

func finish(fp *Fingerprint, priorities []string, block []byte) (*Fingerprint, error) {
	dec := hpack.NewDecoder(65536, nil)
	fields, err := dec.DecodeFull(block)
	if err != nil {
		return nil, fmt.Errorf("h2fp: hpack: %w", err)
	}
	var pseudo []string
	for _, f := range fields {
		if strings.HasPrefix(f.Name, ":") {
			pseudo = append(pseudo, f.Name)
		} else {
			fp.Headers = append(fp.Headers, Header{f.Name, f.Value})
		}
	}
	fp.PseudoHeaderOrder = pseudo
	fp.PriorityFrames = len(priorities)

	settings := make([]string, len(fp.Settings))
	for i, s := range fp.Settings {
		settings[i] = fmt.Sprintf("%d:%d", s[0], s[1])
	}
	wu := "00"
	if fp.WindowUpdate != 0 {
		wu = strconv.FormatUint(uint64(fp.WindowUpdate), 10)
	}
	prio := "0"
	if len(priorities) > 0 {
		prio = strings.Join(priorities, ",")
	}
	short := make([]string, len(pseudo))
	for i, h := range pseudo {
		short[i] = h[1:2]
	}
	fp.Akamai = strings.Join(settings, ";") + "|" + wu + "|" + prio + "|" + strings.Join(short, ",")
	sum := md5.Sum([]byte(fp.Akamai))
	fp.AkamaiHash = hex.EncodeToString(sum[:])
	fp.Family = Family(strings.Join(short, ","), fp.WindowUpdate)
	return fp, nil
}

// safariWindowUpdates are the connection WINDOW_UPDATE increments Safari sends
// (16 and earlier, 17+). curl shares Safari's pseudo-header order, so the
// order alone is not enough to tell them apart.
var safariWindowUpdates = map[uint32]bool{10485760: true, 10420225: true}

// Family guesses the HTTP/2 implementation from the pseudo-header order.
func Family(order string, windowUpdate uint32) string {
	switch order {
	case "m,a,s,p":
		return "chromium"
	case "m,p,a,s":
		return "firefox"
	case "m,s,p,a", "m,s,a,p":
		if safariWindowUpdates[windowUpdate] {
			return "safari"
		}
	}
	return ""
}
