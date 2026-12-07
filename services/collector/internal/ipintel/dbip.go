package ipintel

import (
	"compress/gzip"
	"context"
	"fmt"
	"io"
	"log"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"time"

	"github.com/oschwald/maxminddb-golang"
)

// DBIPUpdater downloads the free DB-IP Lite City and ASN databases (CC BY 4.0,
// no account needed) and keeps them current. DB-IP publishes a new edition at
// the start of each month as <base>/dbip-<edition>-lite-YYYY-MM.mmdb.gz.
type DBIPUpdater struct {
	BaseURL string // default https://download.db-ip.com/free
	Dir     string
	DB      *MMDB
	Client  *http.Client
	Now     func() time.Time
	// RetryInterval is the delay after a failed update (default 10 minutes).
	RetryInterval time.Duration
}

var dbipEditions = []string{"city", "asn"}

func (u *DBIPUpdater) path(edition string) string {
	return filepath.Join(u.Dir, "dbip-"+edition+"-lite.mmdb")
}

// Paths returns where the city and ASN databases are stored.
func (u *DBIPUpdater) Paths() (city, asn string) { return u.path("city"), u.path("asn") }

func (u *DBIPUpdater) now() time.Time {
	if u.Now != nil {
		return u.Now().UTC()
	}
	return time.Now().UTC()
}

func (u *DBIPUpdater) client() *http.Client {
	if u.Client != nil {
		return u.Client
	}
	return &http.Client{Timeout: 10 * time.Minute}
}

func (u *DBIPUpdater) base() string {
	if u.BaseURL != "" {
		return strings.TrimSuffix(u.BaseURL, "/")
	}
	return "https://download.db-ip.com/free"
}

// installedMonth reads the YYYY-MM stamp written next to a database.
func (u *DBIPUpdater) installedMonth(edition string) string {
	b, err := os.ReadFile(u.path(edition) + ".version")
	if err != nil {
		return ""
	}
	return strings.TrimSpace(string(b))
}

// Update downloads any edition older than the newest available month and
// loads it. It returns true if a database changed.
func (u *DBIPUpdater) Update(ctx context.Context) (bool, error) {
	if err := os.MkdirAll(u.Dir, 0o755); err != nil {
		return false, err
	}
	now := u.now()
	// The current month may not be published yet in its first days.
	months := []string{now.Format("2006-01"), now.AddDate(0, -1, 0).Format("2006-01")}
	changed := map[string]string{}
	var firstErr error
	for _, ed := range dbipEditions {
		have := u.installedMonth(ed)
		for _, month := range months {
			if have >= month {
				break // already have this edition or a newer one
			}
			err := u.download(ctx, ed, month)
			if err == errNotPublished {
				continue
			}
			if err != nil {
				if firstErr == nil {
					firstErr = err
				}
				break
			}
			changed[ed] = u.path(ed)
			log.Printf("ipintel: installed DB-IP %s lite %s", ed, month)
			break
		}
	}
	if u.DB != nil {
		// Load whatever is on disk (fresh download or an earlier one) if not loaded yet.
		city, asn := changed["city"], changed["asn"]
		if !u.DB.Ready() {
			city, asn = existing(u.path("city")), existing(u.path("asn"))
		}
		if city != "" || asn != "" {
			if err := u.DB.Swap(city, asn); err != nil && firstErr == nil {
				firstErr = err
			}
		}
	}
	return len(changed) > 0, firstErr
}

func existing(p string) string {
	if _, err := os.Stat(p); err == nil {
		return p
	}
	return ""
}

var errNotPublished = fmt.Errorf("dbip: edition not published")

func (u *DBIPUpdater) download(ctx context.Context, edition, month string) error {
	url := fmt.Sprintf("%s/dbip-%s-lite-%s.mmdb.gz", u.base(), edition, month)
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, url, nil)
	if err != nil {
		return err
	}
	resp, err := u.client().Do(req)
	if err != nil {
		return fmt.Errorf("dbip: %w", err)
	}
	defer resp.Body.Close()
	if resp.StatusCode == http.StatusNotFound {
		return errNotPublished
	}
	if resp.StatusCode != http.StatusOK {
		return fmt.Errorf("dbip: GET %s: %s", url, resp.Status)
	}
	gz, err := gzip.NewReader(resp.Body)
	if err != nil {
		return fmt.Errorf("dbip: %w", err)
	}
	tmp, err := os.CreateTemp(u.Dir, ".dbip-*.tmp")
	if err != nil {
		return err
	}
	defer os.Remove(tmp.Name())
	if _, err := io.Copy(tmp, gz); err != nil {
		tmp.Close()
		return fmt.Errorf("dbip: %w", err)
	}
	if err := tmp.Close(); err != nil {
		return err
	}
	// Validate before replacing the installed copy.
	r, err := maxminddb.Open(tmp.Name())
	if err != nil {
		return fmt.Errorf("dbip: downloaded %s is not a valid database: %w", edition, err)
	}
	r.Close()
	if err := os.Rename(tmp.Name(), u.path(edition)); err != nil {
		return err
	}
	return os.WriteFile(u.path(edition)+".version", []byte(month+"\n"), 0o644)
}

// Run checks for new editions every interval until ctx is cancelled. After a
// failed attempt it retries sooner (RetryInterval, default 10 minutes).
func (u *DBIPUpdater) Run(ctx context.Context, interval time.Duration, lastErr error) {
	retry := u.RetryInterval
	if retry <= 0 {
		retry = 10 * time.Minute
	}
	for {
		wait := interval
		if lastErr != nil {
			wait = retry
		}
		select {
		case <-ctx.Done():
			return
		case <-time.After(wait):
		}
		_, lastErr = u.Update(ctx)
		if lastErr != nil {
			log.Printf("ipintel: DB-IP update: %v (retrying in %s)", lastErr, retry)
		}
	}
}
