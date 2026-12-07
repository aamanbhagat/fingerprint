// Package ipintel resolves an IP address to location, network owner and
// reputation flags through a pluggable Provider.
package ipintel

import (
	"net"

	"github.com/aamanbhagat/fingerprint/services/collector/internal/tzguess"

	"regexp"
	"sync"
	"time"
)

// Info is the JSON shape returned to the browser. Pointer booleans are omitted
// when the provider cannot tell, so the UI can distinguish "no" from "unknown".
type Info struct {
	IP               string   `json:"ip"`
	Version          int      `json:"version"`
	Country          string   `json:"country,omitempty"`
	CountryCode      string   `json:"countryCode,omitempty"`
	Region           string   `json:"region,omitempty"`
	City             string   `json:"city,omitempty"`
	Postal           string   `json:"postal,omitempty"`
	Latitude         *float64 `json:"latitude,omitempty"`
	Longitude        *float64 `json:"longitude,omitempty"`
	AccuracyRadiusKm int      `json:"accuracyRadiusKm,omitempty"`
	TimeZone         string   `json:"timeZone,omitempty"`
	// TimeZoneEstimated is set when the database had no time zone and it was
	// inferred from the country and coordinates (DB-IP Lite).
	TimeZoneEstimated bool   `json:"timeZoneEstimated,omitempty"`
	ASN               uint   `json:"asn,omitempty"`
	Org               string `json:"org,omitempty"`
	IsDatacenter      *bool  `json:"isDatacenter,omitempty"`
	IsVPN             *bool  `json:"isVpn,omitempty"`
	IsTor             *bool  `json:"isTor,omitempty"`
	IsProxy           *bool  `json:"isProxy,omitempty"`
	Provider          string `json:"provider,omitempty"`
}

// Provider looks up geo and network data. Implementations must be safe for
// concurrent use and should not set the reputation flags; Service does that.
type Provider interface {
	Name() string
	Lookup(ip net.IP) (Info, error)
}

// Service combines a Provider with reputation lists and a small cache.
type Service struct {
	provider Provider
	tor      *TorList
	mu       sync.Mutex
	cache    map[string]cached
}

type cached struct {
	info Info
	at   time.Time
}

func NewService(p Provider, tor *TorList) *Service {
	return &Service{provider: p, tor: tor, cache: map[string]cached{}}
}

func boolp(b bool) *bool { return &b }

// Lookup never fails: missing data simply stays empty.
func (s *Service) Lookup(ipStr string) Info {
	s.mu.Lock()
	if c, ok := s.cache[ipStr]; ok && time.Since(c.at) < 10*time.Minute {
		s.mu.Unlock()
		return c.info
	}
	s.mu.Unlock()

	info := Info{IP: ipStr}
	ip := net.ParseIP(ipStr)
	if ip == nil {
		return info
	}
	info.Version = 6
	if ip.To4() != nil {
		info.Version = 4
	}
	if s.provider != nil && !ip.IsLoopback() && !ip.IsPrivate() {
		if got, err := s.provider.Lookup(ip); err == nil {
			got.IP, got.Version, got.Provider = info.IP, info.Version, s.provider.Name()
			info = got
		}
	}
	if info.TimeZone == "" && info.CountryCode != "" {
		info.TimeZone = tzguess.Guess(info.CountryCode, info.Latitude, info.Longitude)
		info.TimeZoneEstimated = info.TimeZone != ""
	}
	if info.ASN != 0 || info.Org != "" {
		dc := IsHostingASN(info.ASN) || hostingOrg.MatchString(info.Org)
		vpn := IsVPNASN(info.ASN) || vpnOrg.MatchString(info.Org)
		info.IsDatacenter = boolp(dc)
		info.IsVPN = boolp(vpn)
		info.IsProxy = boolp(false)
	}
	if s.tor != nil && s.tor.Loaded() {
		info.IsTor = boolp(s.tor.Contains(ipStr))
	}

	s.mu.Lock()
	if len(s.cache) > 10000 {
		s.cache = map[string]cached{}
	}
	s.cache[ipStr] = cached{info, time.Now()}
	s.mu.Unlock()
	return info
}

var (
	hostingOrg = regexp.MustCompile(`(?i)\b(hosting|hosted|cloud|server|servers|datacenter|data center|data-center|vps|colo|colocation|dedicated|amazon|aws|google cloud|microsoft azure|digitalocean|ovh|hetzner|linode|akamai connected cloud|vultr|choopa|contabo|leaseweb|scaleway|online s\.a\.s|oracle|alibaba|tencent|huawei cloud|ionos|hostinger|godaddy|namecheap|kamatera|upcloud|cherry servers|psychz|quadranet|servermania|hostwinds|interserver|liquid web|rackspace|equinix|zenlayer|gcore|g-core|fastly|cloudflare|stackpath|limestone|buyvm|frantech|racknerd|colocrossing|hivelocity|wholesale internet|dataforth|serverius|worldstream|nforce|i3d|tzulo|clouvider|datacamp|cdn77|m247|packethub|xtom|aeza|pq hosting|stark industries|hostkey|selectel|timeweb|firstbyte)\b`)
	vpnOrg     = regexp.MustCompile(`(?i)\b(vpn|proxy|private internet access|nordvpn|expressvpn|surfshark|mullvad|proton|windscribe|cyberghost|hide\.me|ipvanish|torguard|purevpn|astrill|privado)\b`)
)
