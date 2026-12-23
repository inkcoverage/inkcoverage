#!/usr/bin/env bash
# Run from a fresh private staging directory containing bundle.tar.gz.
set -Eeuo pipefail
umask 077
stage=$PWD
main=/opt/inkcoverage-main-2.0
container=inkcoverage-main-inkcoverage-1
test "$#" -eq 1
[[ $1 =~ ^[0-9a-f]{64}$ ]]
printf '%s  bundle.tar.gz\n' "$1" | sha256sum --check -
exec 9>/run/lock/inkcoverage-main-release
flock -n 9
mkdir source
tar --no-same-owner --no-same-permissions -xzf bundle.tar.gz -C source
chmod 755 source
# The container's unprivileged user must be able to read the test mount.
chmod -R u=rwX,go=rX source
old=$(docker inspect "$container" --format '{{.Config.Image}}')
[[ $old == inkcoverage-main:* ]]
old_id=$(docker inspect "$container" --format '{{.Image}}')
test "$old_id" = "$(docker image inspect "$old" --format '{{.Id}}')"
config=$(sha256sum "$main/compose.yml")
grep -Fxq "    image: $old" "$main/compose.yml"
id=$(printf '%.12s' "$1")
new="inkcoverage-main:accuracy-$id"
test "$old" != "$new"
docker build --pull --build-arg GS_BUILD_JOBS=1 -t "$new" source
docker run --rm --network none "$new" gs --version | grep -Fx 10.08.1
docker run --rm --network none --memory 1g --cpus 1 --pids-limit 128 --read-only \
  --tmpfs /tmp:rw,size=1g,uid=1000,gid=1000,mode=1777 \
  --tmpfs /app/tmp:rw,size=1g,uid=1000,gid=1000,mode=0700 \
  -v "$stage/source/tests:/app/tests:ro" -v "$stage/source/scripts:/app/scripts:ro" \
  "$new" python -m unittest discover -s tests
test "$config" = "$(sha256sum "$main/compose.yml")"
test "$old_id" = "$(docker inspect "$container" --format '{{.Image}}')"
backup="/var/backups/inkcoverage-$id-$(date -u +%Y%m%dT%H%M%SZ)"
mkdir -m 700 "$backup"
files=(app.py workload.py lifetime.py outcomes.py pdf_colors.py pdf_inspect.py localization.py heatmap.py channel_preview.py static Dockerfile requirements.txt)
tar -C "$main" -czf "$backup/source.tar.gz" compose.yml "${files[@]}"
docker tag "$old_id" "inkcoverage-main:rollback-$id"
cd "$main"
restart() {
  docker compose -f compose.yml up -d --no-build --no-deps --timeout 160 inkcoverage
}
restore() {
  trap - ERR INT TERM
  echo "Restoring $old from $backup" >&2
  tar -xzf "$backup/source.tar.gz"
  restart
  exit 1
}
trap restore ERR INT TERM
cp -a "$stage/source/"{app.py,workload.py,lifetime.py,outcomes.py,pdf_colors.py,pdf_inspect.py,localization.py,heatmap.py,channel_preview.py,Dockerfile,requirements.txt,static} .
python3 - "$old" "$new" <<'PY'
from pathlib import Path
import sys
p=Path('compose.yml')
data=p.read_text()
needle='    image: '+sys.argv[1]+'\n'
assert data.count(needle)==1
p.write_text(data.replace(needle,'    image: '+sys.argv[2]+'\n'))
PY
restart
test "$(docker inspect "$container" --format '{{.Image}}')" = "$(docker image inspect "$new" --format '{{.Id}}')"
docker exec "$container" gs --version | grep -Fx 10.08.1
python3 - <<'PY'
from urllib.request import urlopen
import time
for origin in ('http://127.0.0.1:8004', 'https://inkcoverage.app'):
    for attempt in range(30):
        try:
            with urlopen(origin+'/api/ping',timeout=4) as r:
                assert r.status==200 and 'no-store' in r.headers.get('Cache-Control','')
            with urlopen(origin+'/de',timeout=5) as r:
                assert b'measurement.css' in r.read()
            break
        except Exception:
            if attempt==29: raise
            time.sleep(1)
PY
trap - ERR INT TERM
echo "Live image $new verified. Prior source and configuration retained in $backup."
