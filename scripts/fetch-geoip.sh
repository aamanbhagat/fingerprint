#!/usr/bin/env bash
# Downloads MaxMind GeoLite2 City + ASN databases into infra/data/collector.
# Requires a free license key: https://www.maxmind.com/en/geolite2/signup
set -euo pipefail
: "${MAXMIND_LICENSE_KEY:?set MAXMIND_LICENSE_KEY}"
dest="${1:-$(dirname "$0")/../infra/data/collector}"
mkdir -p "$dest"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
for edition in GeoLite2-City GeoLite2-ASN; do
  curl -fsSL "https://download.maxmind.com/app/geoip_download?edition_id=${edition}&license_key=${MAXMIND_LICENSE_KEY}&suffix=tar.gz" -o "$tmp/$edition.tgz"
  tar -xzf "$tmp/$edition.tgz" -C "$tmp"
  cp "$tmp"/${edition}_*/"$edition.mmdb" "$dest/"
  echo "installed $dest/$edition.mmdb"
done
