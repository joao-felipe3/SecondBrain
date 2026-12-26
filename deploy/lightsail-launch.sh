#!/bin/sh
# Prepara um servidor Ubuntu 24.04 do Lightsail. Cole em "Add launch script" ao criar a instância: roda uma vez, como root.
# O que ele fez fica em /var/log/cloud-init-output.log. O Lightsail pode ignorar a primeira linha, por isso só sh simples.
set -eu

# com 1 GB de memória, a folga evita que uma atualização do sistema derrube o app
fallocate -l 1G /swapfile
chmod 600 /swapfile
mkswap /swapfile
swapon /swapfile
echo '/swapfile none swap sw 0 0' >>/etc/fstab

export DEBIAN_FRONTEND=noninteractive
apt-get update
apt-get install -y docker.io docker-compose-v2
usermod -aG docker ubuntu

install -d /opt/secondbrain
cd /opt/secondbrain
base=https://raw.githubusercontent.com/joao-felipe3/SecondBrain/main/deploy
curl -fsS --retry 5 "$base/compose.yml" -o compose.yml
curl -fsS --retry 5 "$base/Caddyfile" -o Caddyfile
# nasce sem valores: as senhas são preenchidas depois, dentro do servidor
curl -fsS --retry 5 "$base/env.example" -o .env
chmod 600 .env
chown -R ubuntu:ubuntu /opt/secondbrain
echo 'Servidor pronto.'
