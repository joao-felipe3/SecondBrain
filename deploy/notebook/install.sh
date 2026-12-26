#!/bin/sh
# Põe o app em /opt/secondbrain, com a atualização de toda madrugada. Pode repetir: não liga nem desliga o app.
# Roda no Ubuntu, como root. Quem chama é o install.mjs, que manda as variáveis do app pela entrada.
set -eu
here=$(cd "$(dirname "$0")" && pwd)
dir=/opt/secondbrain
umask 077

mkdir -p "$dir/backups"
# o app roda na imagem como `node` (1000), e é ele que grava as cópias
chown 1000:1000 "$dir/backups"

cat >"$dir/app.env.new"
mv "$dir/app.env.new" "$dir/app.env"
for file in compose.yml update.sh; do
  cp "$here/$file" "$dir/$file.new"
  mv "$dir/$file.new" "$dir/$file"
done

cat >/etc/systemd/system/secondbrain-update.service <<EOF
[Unit]
Description=Atualiza o SecondBrain
Wants=network-online.target
After=network-online.target docker.service

[Service]
Type=oneshot
ExecStart=/bin/sh $dir/update.sh noite
EOF

cat >/etc/systemd/system/secondbrain-update.timer <<EOF
[Unit]
Description=Atualiza o SecondBrain toda madrugada, depois do backup das 3 h

[Timer]
OnCalendar=*-*-* 04:30
Persistent=true

[Install]
WantedBy=timers.target
EOF

systemctl daemon-reload
systemctl enable --quiet --now secondbrain-update.timer
