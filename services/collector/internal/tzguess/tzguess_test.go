package tzguess

import "testing"

func f(v float64) *float64 { return &v }

func TestGuess(t *testing.T) {
	cases := []struct {
		cc       string
		lat, lon *float64
		want     string
	}{
		{"DE", f(52.52), f(13.40), "Europe/Berlin"},
		{"IN", nil, nil, "Asia/Kolkata"},                    // single-zone country, no coordinates
		{"US", f(40.71), f(-74.00), "America/New_York"},     // New York
		{"US", f(34.05), f(-118.24), "America/Los_Angeles"}, // Los Angeles
		{"US", f(33.45), f(-112.07), "America/Phoenix"},     // Phoenix (no DST)
		{"US", f(41.88), f(-87.63), "America/Chicago"},      // Chicago
		{"RU", f(55.75), f(37.62), "Europe/Moscow"},         // Moscow
		{"RU", f(43.12), f(131.89), "Asia/Vladivostok"},     // Vladivostok
		{"BR", f(-23.55), f(-46.63), "America/Sao_Paulo"},   // São Paulo
		{"AU", f(-33.87), f(151.21), "Australia/Sydney"},    // Sydney
		{"au", f(-31.95), f(115.86), "Australia/Perth"},     // lower-case code
		{"XX", f(0), f(0), ""},
	}
	for _, c := range cases {
		if got := Guess(c.cc, c.lat, c.lon); got != c.want {
			t.Errorf("Guess(%s, %v, %v) = %q, want %q", c.cc, deref(c.lat), deref(c.lon), got, c.want)
		}
	}
	if len(byCountry) < 200 {
		t.Errorf("only %d countries parsed", len(byCountry))
	}
}

func deref(p *float64) any {
	if p == nil {
		return nil
	}
	return *p
}

func TestParseISO6709(t *testing.T) {
	lat, lon, ok := parseISO6709("+404251-0740023")
	if !ok || lat < 40.71 || lat > 40.72 || lon > -74.00 || lon < -74.01 {
		t.Errorf("got %v %v %v", lat, lon, ok)
	}
}
