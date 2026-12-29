#!/usr/bin/env bash
# For a throwaway machine of GitHub Actions only: makes a user, a systemd slice and an AppArmor profile, then runs driver.mjs.
set -euo pipefail
[ "${GITHUB_ACTIONS:-}" = true ] || { echo "only on GitHub Actions" >&2; exit 1; }
here=$(cd "$(dirname "$0")" && pwd)
repo=$(dirname "$here")
base=/var/lib/sandbox-trial
home=/home/roam
results=$base/results
mkdir -p "$base"/{bin,agent,seed}
: >"$results"

# Everything said so far as one annotation: these can be read without a login.
report() {
	local code=$? text
	text=$(cat "$results"; [ "$code" = 0 ] || { echo "exit $code"; tail -25 "$base/log" 2>/dev/null; })
	text=${text//'%'/'%25'}; text=${text//$'\r'/}; text=${text//$'\n'/'%0A'}
	echo "::notice title=sandbox trial::$text"
}
trap report EXIT
exec > >(tee -a "$base/log") 2>&1
say() { echo "$*" | tee -a "$results"; }

say "kernel $(uname -r), namespaces restricted before: $(sysctl -n kernel.apparmor_restrict_unprivileged_userns)"
sysctl -q -w kernel.apparmor_restrict_unprivileged_userns=1

useradd --system --create-home --home-dir "$home" --shell /usr/sbin/nologin roam
uid=$(id -u roam)

fetch_node() { # version, folder
	mkdir -p "$2"
	curl -fsS "https://nodejs.org/dist/$1/node-$1-linux-x64.tar.xz" | tar xJ -C "$2" --strip-components=1
}
fetch_node v26.15.1 "$base/node26"
fetch_node v22.23.1 "$base/node22"
install -m 0755 "$base/node22/bin/node" /usr/bin/node
rm -rf /usr/lib/node_modules/npm
mkdir -p /usr/lib/node_modules
cp -r "$base/node22/lib/node_modules/npm" /usr/lib/node_modules/npm
ln -sf ../lib/node_modules/npm/bin/npm-cli.js /usr/bin/npm
rm -f /usr/local/bin/node /usr/local/bin/npm

apt-get update -qq
chown _apt "$base/seed"
(cd "$base/seed" && apt-get download -qq bubblewrap && dpkg-deb -x bubblewrap_*.deb "$base/deb" && rm bubblewrap_*.deb)
install -m 0755 "$base/deb/usr/bin/bwrap" "$base/bin/bwrap"
say "$("$base/bin/bwrap" --version)"
if runuser -u roam -- "$base/bin/bwrap" --unshare-user --ro-bind / / true 2>/dev/null; then say "note: bwrap works without the profile too"; else say "ok   without the profile no sandbox can be made"; fi
apparmor_parser -r "$here/apparmor-bwrap"

curl -fsS -o "$base/agent/claude-real" https://downloads.claude.ai/claude-code-releases/2.1.358/linux-x64/claude
echo "b4867406bbf4053e627d466a46dde08b509962e4f0cd240deefc08ed440617d5  $base/agent/claude-real" | sha256sum -c --quiet -
cp "$here/claude" "$base/agent/claude"
chmod 0755 "$base/agent/"*

git config --global --add safe.directory "$repo"
git -C "$repo" bundle create -q "$base/seed/app.bundle" HEAD
head -c 30000000 /dev/urandom >"$base/seed/big"
chown -R root:root "$base/seed"

plugin=$home/plugin
as_roam() { runuser -u roam -- env HOME="$home" PATH="$base/node26/bin:/usr/bin:/bin" "$@"; }
as_roam git clone -q https://github.com/fcatuhe/pi-roam-bwrap "$plugin"
as_roam git -C "$plugin" checkout -q 4627c6df29245d72e01e526dd3f7b4729fe94a74
as_roam git -C "$plugin" apply - <"$here/plugin.patch"
(cd "$plugin" && as_roam npm ci --ignore-scripts --no-audit --no-fund >/dev/null)
install -o roam -m 0644 "$here/driver.mjs" "$plugin/driver.mjs"

mkdir -p "/etc/systemd/system/user-$uid.slice.d" /etc/hidden
echo no >/etc/hidden/file
printf '[Slice]\nMemoryMax=2G\nMemorySwapMax=256M\nTasksMax=600\n' >"/etc/systemd/system/user-$uid.slice.d/60-trial.conf"
systemctl daemon-reload
loginctl enable-linger roam

chown roam "$results"
unit() { # name, mode: as Pi Roam's own service runs
	systemd-run --quiet --unit="$1" --service-type=exec -p User=roam -p WorkingDirectory="$plugin" -p NoNewPrivileges=yes -p ProtectSystem=full \
		-p InaccessiblePaths=/etc/hidden -p MemoryMax=1G -p StandardOutput="append:$base/log" -p StandardError="append:$base/log" \
		-p "Wants=user@$uid.service" -p "After=user@$uid.service" \
		-E HOME="$home" -E PATH="$base/bin:$base/node26/bin:/usr/bin:/bin" -E XDG_RUNTIME_DIR="/run/user/$uid" -E BASE="$base" -E UID_ROAM="$uid" "${@:3}" \
		"$base/node26/bin/node" --disable-warning=ExperimentalWarning --import @earendil-works/pi-roam/v1/testing/register driver.mjs "$2"
}
touch "$base/log"; chmod 0666 "$base/log"
unit roam-checks checks --wait
say "--- a stop in the middle"
unit roam-hold hold
for _ in $(seq 60); do pgrep -u roam -f 'sleep 98765' >/dev/null && break; sleep 1; done
pgrep -u roam -f 'sleep 98765' >/dev/null || { say "FAIL the long command never started"; exit 1; }
systemctl kill -s KILL --kill-whom=main roam-hold
sleep 3
if pgrep -u roam -f 'sleep 98765' >/dev/null; then say "FAIL a sandbox outlives a killed Pi Roam"; else say "ok   a sandbox dies with a killed Pi Roam"; fi

git -C "$repo" fetch -q "$home/out.bundle" agent:from-sandbox
say "ok   the work came out: $(git -C "$repo" log -1 --format=%s from-sandbox), $(git -C "$repo" diff --shortstat HEAD from-sandbox)"
! grep -q '^FAIL' "$results"
