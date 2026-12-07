#!/usr/bin/env bash
# Downloads IP databases into infra/data/collector (or the directory given as $2).
#
#   ./scripts/fetch-ipdb.sh dbip                         # DB-IP Lite: free, no key (default)
#   MAXMIND_LICENSE_KEY=... ./scripts/fetch-ipdb.sh maxmind
#
# With IPINTEL_PROVIDER=dbip the collector downloads DB-IP Lite by itself, so this
# script is only needed for offline installs or when DBIP_AUTO_UPDATE=false.
set -euo pipefail
vendor="${1:-dbip}"
dest="${2:-$(dirname "$0")/../infra/data/collector}"
mkdir -p "$dest"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT

case "$vendor" in
  dbip)
    # Current month, falling back to last month early in the month.
    for month in "$(date -u +%Y-%m)" "$(date -u -d "$(date -u +%Y-%m-01) -1 month" +%Y-%m)"; do
      ok=1
      for edition in city asn; do
        url="https://download.db-ip.com/free/dbip-${edition}-lite-${month}.mmdb.gz"
        if curl -fsSL "$url" -o "$tmp/$edition.gz"; then
          gunzip -c "$tmp/$edition.gz" > "$dest/dbip-${edition}-lite.mmdb"
          echo "$month" > "$dest/dbip-${edition}-lite.mmdb.version"
          echo "installed $dest/dbip-${edition}-lite.mmdb ($month)"
        else
          ok=0
        fi
      done
      [ "$ok" = 1 ] && exit 0
    done
    echo "DB-IP download failed" >&2; exit 1
    ;;
  maxmind)
    : "${MAXMIND_LICENSE_KEY:?set MAXMIND_LICENSE_KEY (free account at maxmind.com)}"
    for edition in GeoLite2-City GeoLite2-ASN; do
      curl -fsSL "https://download.maxmind.com/app/geoip_download?edition_id=${edition}&license_key=${MAXMIND_LICENSE_KEY}&suffix=tar.gz" -o "$tmp/$edition.tgz"
      tar -xzf "$tmp/$edition.tgz" -C "$tmp"
      cp "$tmp"/${edition}_*/"$edition.mmdb" "$dest/"
      echo "installed $dest/$edition.mmdb"
    done
    ;;
  *) echo "usage: $0 [dbip|maxmind] [dest]" >&2; exit 2 ;;
esac
