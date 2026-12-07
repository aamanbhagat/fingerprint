package ipintel

import (
	"fmt"
	"net"
	"sync"

	"github.com/oschwald/maxminddb-golang"
)

// MMDB reads offline City + ASN databases in MaxMind DB format. Both MaxMind
// GeoLite2/GeoIP2 and DB-IP (Lite or paid) use this format and the same field
// names for everything read here, so switching vendors is a configuration
// change. Readers can be swapped at runtime when a newer database is downloaded.
type MMDB struct {
	name string
	mu   sync.RWMutex
	city *maxminddb.Reader
	asn  *maxminddb.Reader
}

// NewMMDB returns an empty provider; load databases with Swap.
func NewMMDB(name string) *MMDB { return &MMDB{name: name} }

// OpenMMDB opens the databases; either path may be empty.
func OpenMMDB(name, cityPath, asnPath string) (*MMDB, error) {
	m := &MMDB{name: name}
	if err := m.Swap(cityPath, asnPath); err != nil {
		return nil, err
	}
	return m, nil
}

// Swap replaces the open databases. Empty paths keep the current reader.
func (m *MMDB) Swap(cityPath, asnPath string) error {
	var city, asn *maxminddb.Reader
	var err error
	if cityPath != "" {
		if city, err = maxminddb.Open(cityPath); err != nil {
			return fmt.Errorf("open city db: %w", err)
		}
	}
	if asnPath != "" {
		if asn, err = maxminddb.Open(asnPath); err != nil {
			if city != nil {
				city.Close()
			}
			return fmt.Errorf("open asn db: %w", err)
		}
	}
	m.mu.Lock()
	oldCity, oldASN := m.city, m.asn
	if city != nil {
		m.city = city
	}
	if asn != nil {
		m.asn = asn
	}
	m.mu.Unlock()
	if city != nil && oldCity != nil {
		oldCity.Close()
	}
	if asn != nil && oldASN != nil {
		oldASN.Close()
	}
	return nil
}

func (m *MMDB) Name() string { return m.name }

// Ready reports whether at least one database is loaded.
func (m *MMDB) Ready() bool {
	m.mu.RLock()
	defer m.mu.RUnlock()
	return m.city != nil || m.asn != nil
}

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
		TimeZone       string  `maxminddb:"time_zone"` // absent in DB-IP Lite
	} `maxminddb:"location"`
}

type asnRecord struct {
	Number uint   `maxminddb:"autonomous_system_number"`
	Org    string `maxminddb:"autonomous_system_organization"`
}

func (m *MMDB) Lookup(ip net.IP) (Info, error) {
	m.mu.RLock()
	defer m.mu.RUnlock()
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
