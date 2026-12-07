// Package tlsfp parses raw TLS ClientHello messages and computes JA3 / JA4 fingerprints.
package tlsfp

import (
	"encoding/binary"
	"errors"
)

// Extension type IDs referenced by the fingerprint algorithms.
const (
	extServerName          = 0x0000
	extSupportedGroups     = 0x000a
	extECPointFormats      = 0x000b
	extSignatureAlgorithms = 0x000d
	extALPN                = 0x0010
	extSupportedVersions   = 0x002b
)

// ClientHello holds the fields of a ClientHello that fingerprints are built from.
// All lists keep wire order and include GREASE values; use the helpers to filter them.
type ClientHello struct {
	LegacyVersion       uint16
	CipherSuites        []uint16
	CompressionMethods  []uint8
	Extensions          []uint16
	SupportedGroups     []uint16
	ECPointFormats      []uint8
	SignatureAlgorithms []uint16
	SupportedVersions   []uint16
	ALPN                []string
	ServerName          string
}

var errShort = errors.New("tlsfp: truncated ClientHello")

// IsGREASE reports whether v is a GREASE value (RFC 8701): 0x0a0a, 0x1a1a … 0xfafa.
func IsGREASE(v uint16) bool {
	return v&0x0f0f == 0x0a0a && v>>8 == v&0xff
}

type reader struct{ b []byte }

func (r *reader) u8() (uint8, error) {
	if len(r.b) < 1 {
		return 0, errShort
	}
	v := r.b[0]
	r.b = r.b[1:]
	return v, nil
}

func (r *reader) u16() (uint16, error) {
	if len(r.b) < 2 {
		return 0, errShort
	}
	v := binary.BigEndian.Uint16(r.b)
	r.b = r.b[2:]
	return v, nil
}

func (r *reader) bytes(n int) ([]byte, error) {
	if len(r.b) < n {
		return nil, errShort
	}
	v := r.b[:n]
	r.b = r.b[n:]
	return v, nil
}

func (r *reader) vec8() ([]byte, error) {
	n, err := r.u8()
	if err != nil {
		return nil, err
	}
	return r.bytes(int(n))
}

func (r *reader) vec16() ([]byte, error) {
	n, err := r.u16()
	if err != nil {
		return nil, err
	}
	return r.bytes(int(n))
}

func u16list(b []byte) []uint16 {
	out := make([]uint16, 0, len(b)/2)
	for i := 0; i+1 < len(b); i += 2 {
		out = append(out, binary.BigEndian.Uint16(b[i:]))
	}
	return out
}

// ParseHandshake parses a ClientHello handshake message (starting at the
// handshake type byte, without the TLS record header).
func ParseHandshake(msg []byte) (*ClientHello, error) {
	r := &reader{msg}
	typ, err := r.u8()
	if err != nil {
		return nil, err
	}
	if typ != 0x01 {
		return nil, errors.New("tlsfp: not a ClientHello")
	}
	lenBytes, err := r.bytes(3)
	if err != nil {
		return nil, err
	}
	n := int(lenBytes[0])<<16 | int(lenBytes[1])<<8 | int(lenBytes[2])
	body, err := r.bytes(n)
	if err != nil {
		return nil, err
	}
	r = &reader{body}

	ch := &ClientHello{}
	if ch.LegacyVersion, err = r.u16(); err != nil {
		return nil, err
	}
	if _, err = r.bytes(32); err != nil { // random
		return nil, err
	}
	if _, err = r.vec8(); err != nil { // session id
		return nil, err
	}
	suites, err := r.vec16()
	if err != nil {
		return nil, err
	}
	ch.CipherSuites = u16list(suites)
	comp, err := r.vec8()
	if err != nil {
		return nil, err
	}
	ch.CompressionMethods = append([]uint8(nil), comp...)
	if len(r.b) == 0 { // no extensions (very old clients)
		return ch, nil
	}
	exts, err := r.vec16()
	if err != nil {
		return nil, err
	}
	er := &reader{exts}
	for len(er.b) > 0 {
		typ, err := er.u16()
		if err != nil {
			return nil, err
		}
		data, err := er.vec16()
		if err != nil {
			return nil, err
		}
		ch.Extensions = append(ch.Extensions, typ)
		d := &reader{data}
		switch typ {
		case extServerName:
			if list, err := d.vec16(); err == nil {
				lr := &reader{list}
				for len(lr.b) > 0 {
					nt, err1 := lr.u8()
					name, err2 := lr.vec16()
					if err1 != nil || err2 != nil {
						break
					}
					if nt == 0 {
						ch.ServerName = string(name)
					}
				}
			}
		case extSupportedGroups:
			if list, err := d.vec16(); err == nil {
				ch.SupportedGroups = u16list(list)
			}
		case extECPointFormats:
			if list, err := d.vec8(); err == nil {
				ch.ECPointFormats = append([]uint8(nil), list...)
			}
		case extSignatureAlgorithms:
			if list, err := d.vec16(); err == nil {
				ch.SignatureAlgorithms = u16list(list)
			}
		case extALPN:
			if list, err := d.vec16(); err == nil {
				lr := &reader{list}
				for len(lr.b) > 0 {
					p, err := lr.vec8()
					if err != nil {
						break
					}
					ch.ALPN = append(ch.ALPN, string(p))
				}
			}
		case extSupportedVersions:
			if list, err := d.vec8(); err == nil {
				ch.SupportedVersions = u16list(list)
			}
		}
	}
	return ch, nil
}

// HandshakeFromRecords extracts the ClientHello handshake message from one or
// more TLS records. need > 0 means more record bytes are required.
func HandshakeFromRecords(buf []byte) (msg []byte, need int, err error) {
	var hs []byte
	b := buf
	for {
		if len(b) < 5 {
			return nil, 5 - len(b), nil
		}
		if b[0] != 0x16 {
			return nil, 0, errors.New("tlsfp: not a TLS handshake record")
		}
		rl := int(binary.BigEndian.Uint16(b[3:5]))
		if len(b) < 5+rl {
			return nil, 5 + rl - len(b), nil
		}
		hs = append(hs, b[5:5+rl]...)
		b = b[5+rl:]
		if len(hs) >= 4 {
			total := 4 + (int(hs[1])<<16 | int(hs[2])<<8 | int(hs[3]))
			if len(hs) >= total {
				return hs[:total], 0, nil
			}
		}
	}
}
