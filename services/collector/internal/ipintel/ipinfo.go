package ipintel

import (
	"encoding/json"
	"fmt"
	"net"
	"net/http"
	"strconv"
	"strings"
	"time"
)

// IPinfo uses the ipinfo.io API (needs a token; per-request cost on paid plans).
type IPinfo struct {
	Token  string
	Client *http.Client
}

func (p *IPinfo) Name() string { return "ipinfo" }

func (p *IPinfo) Lookup(ip net.IP) (Info, error) {
	c := p.Client
	if c == nil {
		c = &http.Client{Timeout: 3 * time.Second}
	}
	req, _ := http.NewRequest(http.MethodGet, "https://ipinfo.io/"+ip.String()+"/json", nil)
	req.Header.Set("Authorization", "Bearer "+p.Token)
	resp, err := c.Do(req)
	if err != nil {
		return Info{}, err
	}
	defer resp.Body.Close()
	if resp.StatusCode != 200 {
		return Info{}, fmt.Errorf("ipinfo: %s", resp.Status)
	}
	var r struct {
		City, Region, Country, Loc, Org, Postal, Timezone string
		Privacy                                           *struct{ VPN, Proxy, Tor, Hosting bool }
	}
	if err := json.NewDecoder(resp.Body).Decode(&r); err != nil {
		return Info{}, err
	}
	info := Info{City: r.City, Region: r.Region, CountryCode: r.Country, Country: r.Country, Postal: r.Postal, TimeZone: r.Timezone}
	if lat, lon, ok := strings.Cut(r.Loc, ","); ok {
		la, _ := strconv.ParseFloat(lat, 64)
		lo, _ := strconv.ParseFloat(lon, 64)
		info.Latitude, info.Longitude = &la, &lo
	}
	if asn, org, ok := strings.Cut(r.Org, " "); ok && strings.HasPrefix(asn, "AS") {
		n, _ := strconv.Atoi(asn[2:])
		info.ASN, info.Org = uint(n), org
	}
	return info, nil
}
