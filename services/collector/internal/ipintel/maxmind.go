package ipintel

import (
	"fmt"
	"net"

	"github.com/oschwald/maxminddb-golang"
)

// MaxMind reads GeoLite2 / GeoIP2 City and ASN databases (offline, no per-request cost).
type MaxMind struct {
	city *maxminddb.Reader
	asn  *maxminddb.Reader
}

// OpenMaxMind opens the databases; either path may be empty.
func OpenMaxMind(cityPath, asnPath string) (*MaxMind, error) {
	m := &MaxMind{}
	var err error
	if cityPath != "" {
		if m.city, err = maxminddb.Open(cityPath); err != nil {
			return nil, fmt.Errorf("open city db: %w", err)
		}
	}
	if asnPath != "" {
		if m.asn, err = maxminddb.Open(asnPath); err != nil {
			return nil, fmt.Errorf("open asn db: %w", err)
		}
	}
	return m, nil
}

func (m *MaxMind) Name() string { return "maxmind" }

type cityRecord struct {
	Country struct {
		ISOCode string            `maxminddb:"iso_code"`
		Names   map[string]string `maxminddb:"names"`
	} `maxminddb:"country"`
	Subdivisions []struct {
		Names map[string]string `maxminddb:"names"`
	} `maxminddb:"subdivisions"`
	City struct {
		Names map[string]string `maxminddb:"names"`
	} `maxminddb:"city"`
	Postal struct {
		Code string `maxminddb:"code"`
	} `maxminddb:"postal"`
	Location struct {
		Latitude       float64 `maxminddb:"latitude"`
		Longitude      float64 `maxminddb:"longitude"`
		AccuracyRadius int     `maxminddb:"accuracy_radius"`
		TimeZone       string  `maxminddb:"time_zone"`
	} `maxminddb:"location"`
}

type asnRecord struct {
	Number uint   `maxminddb:"autonomous_system_number"`
	Org    string `maxminddb:"autonomous_system_organization"`
}

func (m *MaxMind) Lookup(ip net.IP) (Info, error) {
	var info Info
	if m.city != nil {
		var r cityRecord
		if err := m.city.Lookup(ip, &r); err != nil {
			return info, err
		}
		info.CountryCode = r.Country.ISOCode
		info.Country = r.Country.Names["en"]
		if len(r.Subdivisions) > 0 {
			info.Region = r.Subdivisions[0].Names["en"]
		}
		info.City = r.City.Names["en"]
		info.Postal = r.Postal.Code
		if r.Location.Latitude != 0 || r.Location.Longitude != 0 {
			lat, lon := r.Location.Latitude, r.Location.Longitude
			info.Latitude, info.Longitude = &lat, &lon
		}
		info.AccuracyRadiusKm = r.Location.AccuracyRadius
		info.TimeZone = r.Location.TimeZone
	}
	if m.asn != nil {
		var r asnRecord
		if err := m.asn.Lookup(ip, &r); err == nil {
			info.ASN, info.Org = r.Number, r.Org
		}
	}
	return info, nil
}
