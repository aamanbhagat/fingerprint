package tlsfp

import (
	"crypto/md5"
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"sort"
	"strconv"
	"strings"
)

// Fingerprint is the JSON shape returned to the browser.
type Fingerprint struct {
	Version             string   `json:"version"`
	JA3                 string   `json:"ja3"`
	JA3Hash             string   `json:"ja3Hash"`
	JA3N                string   `json:"ja3n"`
	JA3NHash            string   `json:"ja3nHash"`
	JA4                 string   `json:"ja4"`
	JA4R                string   `json:"ja4r"`
	Ciphers             []uint16 `json:"ciphers"`
	Extensions          []uint16 `json:"extensions"`
	Curves              []uint16 `json:"curves"`
	SignatureAlgorithms []uint16 `json:"signatureAlgorithms"`
	ALPN                []string `json:"alpn"`
	SNI                 string   `json:"sni"`
	GREASE              bool     `json:"grease"`
	SupportedVersions   []string `json:"supportedVersions"`
	Family              string   `json:"family,omitempty"`
}

func noGrease(in []uint16) []uint16 {
	out := make([]uint16, 0, len(in))
	for _, v := range in {
		if !IsGREASE(v) {
			out = append(out, v)
		}
	}
	return out
}

func joinDec[T uint8 | uint16](vs []T) string {
	s := make([]string, len(vs))
	for i, v := range vs {
		s[i] = strconv.Itoa(int(v))
	}
	return strings.Join(s, "-")
}

func joinHex(vs []uint16) string {
	s := make([]string, len(vs))
	for i, v := range vs {
		s[i] = fmt.Sprintf("%04x", v)
	}
	return strings.Join(s, ",")
}

func sha12(s string) string {
	if s == "" {
		return "000000000000"
	}
	h := sha256.Sum256([]byte(s))
	return hex.EncodeToString(h[:])[:12]
}

func versionName(v uint16) string {
	switch v {
	case 0x0304:
		return "TLS 1.3"
	case 0x0303:
		return "TLS 1.2"
	case 0x0302:
		return "TLS 1.1"
	case 0x0301:
		return "TLS 1.0"
	case 0x0300:
		return "SSL 3.0"
	}
	return fmt.Sprintf("0x%04x", v)
}

func ja4Version(v uint16) string {
	switch v {
	case 0x0304:
		return "13"
	case 0x0303:
		return "12"
	case 0x0302:
		return "11"
	case 0x0301:
		return "10"
	case 0x0300:
		return "s3"
	}
	return "00"
}

// MaxVersion is the highest non-GREASE supported_versions entry, or the legacy version.
func (ch *ClientHello) MaxVersion() uint16 {
	max := uint16(0)
	for _, v := range noGrease(ch.SupportedVersions) {
		if v > max {
			max = v
		}
	}
	if max == 0 {
		return ch.LegacyVersion
	}
	return max
}

// JA3 returns the JA3 string: version,ciphers,extensions,curves,pointformats.
func (ch *ClientHello) JA3(sortExtensions bool) string {
	exts := noGrease(ch.Extensions)
	if sortExtensions {
		exts = append([]uint16(nil), exts...)
		sort.Slice(exts, func(i, j int) bool { return exts[i] < exts[j] })
	}
	return fmt.Sprintf("%d,%s,%s,%s,%s",
		ch.LegacyVersion,
		joinDec(noGrease(ch.CipherSuites)),
		joinDec(exts),
		joinDec(noGrease(ch.SupportedGroups)),
		joinDec(ch.ECPointFormats),
	)
}

func alpnCode(alpn []string) string {
	if len(alpn) == 0 || alpn[0] == "" {
		return "00"
	}
	p := alpn[0]
	first, last := p[0], p[len(p)-1]
	isAlnum := func(c byte) bool {
		return (c >= '0' && c <= '9') || (c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z')
	}
	if !isAlnum(first) || !isAlnum(last) {
		h := hex.EncodeToString([]byte(p))
		return string(h[0]) + string(h[len(h)-1])
	}
	return string(first) + string(last)
}

// JA4 computes the JA4 fingerprint (FoxIO spec) for a TCP ClientHello.
// raw=true returns the unhashed JA4_r form.
func (ch *ClientHello) JA4(raw bool) string {
	ciphers := noGrease(ch.CipherSuites)
	exts := noGrease(ch.Extensions)
	sni := "i"
	if ch.ServerName != "" {
		sni = "d"
	}
	count := func(n int) string {
		if n > 99 {
			n = 99
		}
		return fmt.Sprintf("%02d", n)
	}
	a := "t" + ja4Version(ch.MaxVersion()) + sni + count(len(ciphers)) + count(len(exts)) + alpnCode(ch.ALPN)

	sortedC := append([]uint16(nil), ciphers...)
	sort.Slice(sortedC, func(i, j int) bool { return sortedC[i] < sortedC[j] })
	var sortedE []uint16
	for _, e := range exts {
		if e != extServerName && e != extALPN {
			sortedE = append(sortedE, e)
		}
	}
	sort.Slice(sortedE, func(i, j int) bool { return sortedE[i] < sortedE[j] })

	b := joinHex(sortedC)
	c := joinHex(sortedE)
	if sigs := noGrease(ch.SignatureAlgorithms); len(sigs) > 0 {
		c += "_" + joinHex(sigs)
	}
	if raw {
		return a + "_" + b + "_" + c
	}
	cHash := "000000000000"
	if len(sortedE) > 0 {
		cHash = sha12(c)
	}
	return a + "_" + sha12(b) + "_" + cHash
}

// knownCipherHashes maps the order-insensitive JA4_b section to a TLS stack.
var knownCipherHashes = map[string]string{
	"8daaf6152771": "chromium",
	"5b57614c22b0": "firefox",
	"a09f3c656075": "safari",
	"f57a46bbacb6": "go",
	"e8f1e7e78f70": "openssl",
}

// Family guesses the TLS implementation from the JA4 cipher section.
func Family(ja4 string) string {
	parts := strings.Split(ja4, "_")
	if len(parts) < 2 {
		return ""
	}
	return knownCipherHashes[parts[1]]
}

// Compute builds the full Fingerprint for a ClientHello.
func Compute(ch *ClientHello) Fingerprint {
	ja3 := ch.JA3(false)
	ja3n := ch.JA3(true)
	m1 := md5.Sum([]byte(ja3))
	m2 := md5.Sum([]byte(ja3n))
	grease := false
	for _, v := range ch.CipherSuites {
		if IsGREASE(v) {
			grease = true
		}
	}
	var versions []string
	for _, v := range noGrease(ch.SupportedVersions) {
		versions = append(versions, versionName(v))
	}
	ja4 := ch.JA4(false)
	return Fingerprint{
		Version:             versionName(ch.MaxVersion()),
		JA3:                 ja3,
		JA3Hash:             hex.EncodeToString(m1[:]),
		JA3N:                ja3n,
		JA3NHash:            hex.EncodeToString(m2[:]),
		JA4:                 ja4,
		JA4R:                ch.JA4(true),
		Ciphers:             noGrease(ch.CipherSuites),
		Extensions:          noGrease(ch.Extensions),
		Curves:              noGrease(ch.SupportedGroups),
		SignatureAlgorithms: noGrease(ch.SignatureAlgorithms),
		ALPN:                ch.ALPN,
		SNI:                 ch.ServerName,
		GREASE:              grease,
		SupportedVersions:   versions,
		Family:              Family(ja4),
	}
}
