package ipintel

import (
	"net"
	"testing"
)

type fake struct{ info Info }

func (f fake) Name() string                { return "fake" }
func (f fake) Lookup(net.IP) (Info, error) { return f.info, nil }

func TestClassification(t *testing.T) {
	tor := NewTorList("")
	tor.Load("# exits\n185.220.101.1\n")
	cases := []struct {
		name           string
		ip             string
		info           Info
		dc, vpn, isTor bool
	}{
		{"residential", "203.0.113.10", Info{ASN: 7922, Org: "Comcast Cable Communications, LLC"}, false, false, false},
		{"aws", "203.0.113.11", Info{ASN: 16509, Org: "AMAZON-02"}, true, false, false},
		{"hosting by name", "203.0.113.12", Info{ASN: 99999, Org: "Some Cloud Hosting Ltd"}, true, false, false},
		{"vpn asn", "203.0.113.13", Info{ASN: 9009, Org: "M247 Europe SRL"}, true, true, false},
		{"tor", "185.220.101.1", Info{ASN: 208294, Org: "Foundation for Applied Privacy"}, false, false, true},
	}
	for _, c := range cases {
		s := NewService(fake{c.info}, tor)
		got := s.Lookup(c.ip)
		if *got.IsDatacenter != c.dc || *got.IsVPN != c.vpn || *got.IsTor != c.isTor {
			t.Errorf("%s: dc=%v vpn=%v tor=%v", c.name, *got.IsDatacenter, *got.IsVPN, *got.IsTor)
		}
		if got.Provider != "fake" || got.Version != 4 {
			t.Errorf("%s: provider/version %+v", c.name, got)
		}
	}
}

func TestPrivateIPsSkipProvider(t *testing.T) {
	s := NewService(fake{Info{Country: "X"}}, nil)
	got := s.Lookup("127.0.0.1")
	if got.Country != "" || got.IsDatacenter != nil {
		t.Errorf("loopback should not be looked up: %+v", got)
	}
	if v := s.Lookup("2001:db8::1").Version; v != 6 {
		t.Errorf("version %d", v)
	}
}
