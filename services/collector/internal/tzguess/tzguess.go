// Package tzguess estimates an IANA time zone from a country code and
// coordinates, for IP databases (such as DB-IP Lite) that carry no time zone.
//
// It uses the tz database's zone1970.tab (public domain), which lists every
// zone with the countries it covers and the coordinates of its principal city,
// and picks the nearest zone that covers the country.
package tzguess

import (
	_ "embed"
	"math"
	"strconv"
	"strings"
)

//go:embed zone1970.tab
var zoneTab string

type zone struct {
	name     string
	lat, lon float64
}

var byCountry = parse(zoneTab)

func parse(tab string) map[string][]zone {
	out := map[string][]zone{}
	for _, line := range strings.Split(tab, "\n") {
		if line == "" || line[0] == '#' {
			continue
		}
		f := strings.Split(line, "\t")
		if len(f) < 3 {
			continue
		}
		lat, lon, ok := parseISO6709(f[1])
		if !ok {
			continue
		}
		for _, cc := range strings.Split(f[0], ",") {
			out[cc] = append(out[cc], zone{f[2], lat, lon})
		}
	}
	return out
}

// parseISO6709 parses ±DDMM±DDDMM or ±DDMMSS±DDDMMSS.
func parseISO6709(s string) (lat, lon float64, ok bool) {
	i := strings.IndexAny(s[1:], "+-") + 1
	if i <= 0 {
		return 0, 0, false
	}
	conv := func(p string, degDigits int) (float64, bool) {
		sign := 1.0
		if p[0] == '-' {
			sign = -1
		}
		p = p[1:]
		if len(p) < degDigits+2 {
			return 0, false
		}
		d, err1 := strconv.Atoi(p[:degDigits])
		m, err2 := strconv.Atoi(p[degDigits : degDigits+2])
		sec := 0
		var err3 error
		if len(p) >= degDigits+4 {
			sec, err3 = strconv.Atoi(p[degDigits+2 : degDigits+4])
		}
		if err1 != nil || err2 != nil || err3 != nil {
			return 0, false
		}
		return sign * (float64(d) + float64(m)/60 + float64(sec)/3600), true
	}
	lat, ok1 := conv(s[:i], 2)
	lon, ok2 := conv(s[i:], 3)
	return lat, lon, ok1 && ok2
}

// Guess returns the most likely time zone for an IP located in country cc
// (ISO 3166 alpha-2) at the given coordinates, or "" if the country is unknown.
// lat/lon may be nil; then the country's first listed zone is returned, which
// is exact for the many countries with a single zone.
func Guess(cc string, lat, lon *float64) string {
	zones := byCountry[strings.ToUpper(cc)]
	if len(zones) == 0 {
		return ""
	}
	if len(zones) == 1 || lat == nil || lon == nil {
		return zones[0].name
	}
	best, bestD := zones[0].name, math.MaxFloat64
	for _, z := range zones {
		if d := distance(*lat, *lon, z.lat, z.lon); d < bestD {
			best, bestD = z.name, d
		}
	}
	return best
}

// distance is the great-circle distance in radians (haversine).
func distance(lat1, lon1, lat2, lon2 float64) float64 {
	rad := math.Pi / 180
	dLat := (lat2 - lat1) * rad
	dLon := (lon2 - lon1) * rad
	a := math.Sin(dLat/2)*math.Sin(dLat/2) + math.Cos(lat1*rad)*math.Cos(lat2*rad)*math.Sin(dLon/2)*math.Sin(dLon/2)
	return 2 * math.Atan2(math.Sqrt(a), math.Sqrt(1-a))
}
