package ipintel

import (
	"bytes"
	"compress/gzip"
	"context"
	"net"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"sync/atomic"
	"testing"
	"time"

	"github.com/maxmind/mmdbwriter"
	"github.com/maxmind/mmdbwriter/mmdbtype"
)

// writeDB builds a small .mmdb with one network, shaped like DB-IP Lite.
func writeDB(t *testing.T, dbType, cidr string, rec mmdbtype.Map) []byte {
	t.Helper()
	w, err := mmdbwriter.New(mmdbwriter.Options{DatabaseType: dbType, RecordSize: 24, IncludeReservedNetworks: true})
	if err != nil {
		t.Fatal(err)
	}
	_, network, _ := net.ParseCIDR(cidr)
	if err := w.Insert(network, rec); err != nil {
		t.Fatal(err)
	}
	var buf bytes.Buffer
	if _, err := w.WriteTo(&buf); err != nil {
		t.Fatal(err)
	}
	return buf.Bytes()
}

func cityDB(t *testing.T, city string, lat, lon float64) []byte {
	return writeDB(t, "DBIP-City-Lite", "203.0.113.0/24", mmdbtype.Map{
		"country":      mmdbtype.Map{"iso_code": mmdbtype.String("US"), "names": mmdbtype.Map{"en": mmdbtype.String("United States")}},
		"city":         mmdbtype.Map{"names": mmdbtype.Map{"en": mmdbtype.String(city)}},
		"location":     mmdbtype.Map{"latitude": mmdbtype.Float64(lat), "longitude": mmdbtype.Float64(lon)},
		"subdivisions": mmdbtype.Slice{mmdbtype.Map{"names": mmdbtype.Map{"en": mmdbtype.String("State")}}},
	})
}

func asnDB(t *testing.T) []byte {
	return writeDB(t, "DBIP-ASN-Lite", "203.0.113.0/24", mmdbtype.Map{
		"autonomous_system_number":       mmdbtype.Uint32(16509),
		"autonomous_system_organization": mmdbtype.String("Amazon.com, Inc."),
	})
}

func gz(t *testing.T, b []byte) []byte {
	var buf bytes.Buffer
	w := gzip.NewWriter(&buf)
	_, _ = w.Write(b)
	_ = w.Close()
	return buf.Bytes()
}

func TestMMDBWithEstimatedTimeZone(t *testing.T) {
	dir := t.TempDir()
	cityPath, asnPath := filepath.Join(dir, "c.mmdb"), filepath.Join(dir, "a.mmdb")
	_ = os.WriteFile(cityPath, cityDB(t, "Los Angeles", 34.05, -118.24), 0o644)
	_ = os.WriteFile(asnPath, asnDB(t), 0o644)
	db, err := OpenMMDB("dbip", cityPath, asnPath)
	if err != nil {
		t.Fatal(err)
	}
	info := NewService(db, nil).Lookup("203.0.113.9")
	if info.City != "Los Angeles" || info.CountryCode != "US" || info.ASN != 16509 || info.Provider != "dbip" {
		t.Fatalf("lookup: %+v", info)
	}
	if info.TimeZone != "America/Los_Angeles" || !info.TimeZoneEstimated {
		t.Errorf("time zone %q estimated=%v", info.TimeZone, info.TimeZoneEstimated)
	}
	if info.IsDatacenter == nil || !*info.IsDatacenter {
		t.Error("AWS ASN should be flagged as datacenter")
	}

	// Hot swap to a newer database.
	_ = os.WriteFile(cityPath, cityDB(t, "New York", 40.71, -74.0), 0o644)
	if err := db.Swap(cityPath, ""); err != nil {
		t.Fatal(err)
	}
	if got := NewService(db, nil).Lookup("203.0.113.9"); got.City != "New York" || got.TimeZone != "America/New_York" || got.ASN != 16509 {
		t.Errorf("after swap: %+v", got)
	}
}

func TestDBIPUpdater(t *testing.T) {
	now := time.Date(2026, 12, 2, 0, 0, 0, 0, time.UTC)
	files := map[string][]byte{
		// December is not published yet: the updater must fall back to November.
		"/dbip-city-lite-2026-11.mmdb.gz": gz(t, cityDB(t, "Chicago", 41.88, -87.63)),
		"/dbip-asn-lite-2026-11.mmdb.gz":  gz(t, asnDB(t)),
	}
	var hits atomic.Int32
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		hits.Add(1)
		b, ok := files[r.URL.Path]
		if !ok {
			http.NotFound(w, r)
			return
		}
		_, _ = w.Write(b)
	}))
	defer srv.Close()

	db := &MMDB{name: "dbip"}
	u := &DBIPUpdater{BaseURL: srv.URL, Dir: t.TempDir(), DB: db, Now: func() time.Time { return now }}
	changed, err := u.Update(context.Background())
	if err != nil || !changed {
		t.Fatalf("first update: changed=%v err=%v", changed, err)
	}
	if got := NewService(db, nil).Lookup("203.0.113.1"); got.City != "Chicago" || got.TimeZone != "America/Chicago" {
		t.Fatalf("lookup after download: %+v", got)
	}
	if m := u.installedMonth("city"); m != "2026-11" {
		t.Errorf("version stamp %q", m)
	}

	// Same month again: probes December (404) but does not re-download November.
	before := hits.Load()
	if changed, err := u.Update(context.Background()); err != nil || changed {
		t.Errorf("second update: changed=%v err=%v", changed, err)
	}
	if n := hits.Load() - before; n != 2 {
		t.Errorf("expected 2 probe requests (one per edition), got %d", n)
	}

	// December is published: picked up and swapped in.
	files["/dbip-city-lite-2026-12.mmdb.gz"] = gz(t, cityDB(t, "Denver", 39.74, -104.99))
	if changed, err := u.Update(context.Background()); err != nil || !changed {
		t.Fatalf("third update: changed=%v err=%v", changed, err)
	}
	if got := NewService(db, nil).Lookup("203.0.113.2"); got.City != "Denver" || got.TimeZone != "America/Denver" {
		t.Errorf("after monthly update: %+v", got)
	}

	// A corrupt download must not replace a working database.
	files["/dbip-asn-lite-2026-12.mmdb.gz"] = gz(t, []byte("not a database"))
	if _, err := u.Update(context.Background()); err == nil || !strings.Contains(err.Error(), "not a valid database") {
		t.Errorf("expected validation error, got %v", err)
	}
	if got := NewService(db, nil).Lookup("203.0.113.3"); got.ASN != 16509 {
		t.Errorf("ASN db should survive a bad download: %+v", got)
	}
}

func TestRunRetriesAfterFailure(t *testing.T) {
	var hits atomic.Int32
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		hits.Add(1)
		http.Error(w, "boom", http.StatusInternalServerError)
	}))
	defer srv.Close()
	u := &DBIPUpdater{BaseURL: srv.URL, Dir: t.TempDir(), DB: NewMMDB("dbip"), RetryInterval: 20 * time.Millisecond}
	ctx, cancel := context.WithTimeout(context.Background(), 150*time.Millisecond)
	defer cancel()
	u.Run(ctx, time.Hour, context.DeadlineExceeded) // pretend the first attempt failed
	if hits.Load() < 3 {
		t.Errorf("expected quick retries after a failure, got %d requests", hits.Load())
	}
}
