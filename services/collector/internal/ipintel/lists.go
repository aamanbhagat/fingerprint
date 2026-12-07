package ipintel

import (
	"bufio"
	"context"
	"log"
	"net/http"
	"strings"
	"sync"
	"time"
)

// Major cloud, hosting and colocation networks. Traffic from them is almost
// never a regular consumer browsing from home.
var hostingASNs = map[uint]bool{
	16509: true, 14618: true, 8987: true, // Amazon AWS
	15169: true, 396982: true, 19527: true, // Google / Google Cloud
	8075: true, 8068: true, 8069: true, // Microsoft Azure
	14061: true,              // DigitalOcean
	16276: true, 35540: true, // OVH
	24940: true, 213230: true, 212317: true, // Hetzner
	63949: true,              // Linode / Akamai
	20473: true,              // Vultr (Choopa)
	51167: true,              // Contabo
	60781: true, 28753: true, // Leaseweb
	12876: true,              // Scaleway
	31898: true,              // Oracle Cloud
	45102: true, 37963: true, // Alibaba
	132203: true, 45090: true, // Tencent
	136907: true,               // Huawei Cloud
	8560:   true,               // IONOS
	47583:  true,               // Hostinger
	36352:  true,               // ColoCrossing
	40676:  true,               // Psychz
	8100:   true,               // QuadraNet
	62240:  true,               // Clouvider
	29802:  true,               // Hivelocity
	32097:  true,               // WholeSale Internet
	53667:  true,               // FranTech / BuyVM
	55286:  true,               // ServerMania
	54290:  true,               // Hostwinds
	19318:  true,               // Interserver
	13335:  true,               // Cloudflare (WARP / Workers)
	54113:  true,               // Fastly
	199524: true, 202422: true, // G-Core
	21859:  true,  // Zenlayer
	49981:  true,  // WorldStream
	43350:  true,  // NForce
	210644: true,  // Aeza
	44477:  true,  // Stark Industries
	57043:  true,  // HostKey
	49505:  true,  // Selectel
	9123:   true,  // Timeweb
	3214:   true,  // xTom
	23470:  true,  // ReliableSite
	174:    false, // Cogent is a transit ISP: explicitly not hosting
}

// Networks dominated by commercial VPN exit servers.
var vpnASNs = map[uint]bool{
	9009:   true, // M247 (NordVPN, PIA, Surfshark, …)
	60068:  true, // Datacamp / CDN77
	212238: true, // Datacamp
	147049: true, // PacketHub
	136787: true, // TEFINCOM (NordVPN)
	207137: true, // PacketHub
	39351:  true, // 31173 Services (Mullvad)
	198605: true, // AvastVPN / Gen Digital
	209854: true, // Surfshark
	396356: true, // Latitude.sh / Maxihost (VPNs)
	206092: true, // IPXO
	62041:  true, // Telegram Messenger (proxies)
	210558: true, // 1337 Services (Proton)
	51852:  true, // Private Layer
	64267:  true, // Sprious (proxy)
}

func IsHostingASN(asn uint) bool { return hostingASNs[asn] }
func IsVPNASN(asn uint) bool     { return vpnASNs[asn] }

// TorList keeps a periodically refreshed set of Tor exit IPs.
type TorList struct {
	url    string
	mu     sync.RWMutex
	set    map[string]struct{}
	loaded bool
}

func NewTorList(url string) *TorList { return &TorList{url: url, set: map[string]struct{}{}} }

func (t *TorList) Loaded() bool {
	t.mu.RLock()
	defer t.mu.RUnlock()
	return t.loaded
}

func (t *TorList) Contains(ip string) bool {
	t.mu.RLock()
	defer t.mu.RUnlock()
	_, ok := t.set[ip]
	return ok
}

// Load replaces the set from newline-separated IPs.
func (t *TorList) Load(lines string) {
	set := map[string]struct{}{}
	sc := bufio.NewScanner(strings.NewReader(lines))
	for sc.Scan() {
		if l := strings.TrimSpace(sc.Text()); l != "" && !strings.HasPrefix(l, "#") {
			set[l] = struct{}{}
		}
	}
	t.mu.Lock()
	t.set, t.loaded = set, true
	t.mu.Unlock()
}

// Run refreshes the list every interval until ctx is cancelled.
func (t *TorList) Run(ctx context.Context, interval time.Duration) {
	if t.url == "" {
		return
	}
	fetch := func() {
		req, _ := http.NewRequestWithContext(ctx, http.MethodGet, t.url, nil)
		resp, err := http.DefaultClient.Do(req)
		if err != nil {
			log.Printf("tor list: %v", err)
			return
		}
		defer resp.Body.Close()
		var sb strings.Builder
		sc := bufio.NewScanner(resp.Body)
		for sc.Scan() {
			sb.WriteString(sc.Text())
			sb.WriteByte('\n')
		}
		t.Load(sb.String())
		log.Printf("tor list: %d exit nodes", len(t.set))
	}
	fetch()
	tk := time.NewTicker(interval)
	defer tk.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case <-tk.C:
			fetch()
		}
	}
}
