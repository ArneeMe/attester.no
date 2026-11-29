#!/bin/sh
# Once per server, with sudo. Installs the timer that runs update.sh as the
# user who owns this checkout.
set -eu
dir=$(cd "$(dirname "$0")" && pwd)
user=$(stat -c %U "$dir")
sed -e "s|@DIR@|$dir|" -e "s|@USER@|$user|" "$dir/attester-update.service" > /etc/systemd/system/attester-update.service
cp "$dir/attester-update.timer" /etc/systemd/system/attester-update.timer
systemctl daemon-reload
systemctl enable --now attester-update.timer
