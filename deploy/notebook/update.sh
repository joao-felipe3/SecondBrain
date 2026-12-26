#!/bin/sh
# Baixa a versão mais nova do app. Se ela não subir, volta para a anterior.
# O Ubuntu roda isto toda madrugada; para rodar na hora, veja Project/DEPLOY.md.
set -eu
cd "$(dirname "$0")"

previous=secondbrain-previous

log() {
  echo "$(date '+%Y-%m-%d %H:%M') $1" | tee -a update.log
}

# espera o app responder: é a mesma conferência de saúde que está na imagem
start() {
  docker compose up -d --wait --wait-timeout 180
}

image_id() {
  docker image inspect -f '{{.Id}}' "$image" 2>/dev/null || true
}

image=$(docker compose config --images) || {
  log 'Nada mudou: confira o app.env e o compose.yml.'
  exit 1
}
before=$(image_id)
# com nome próprio, a versão atual não some quando a nova chega
[ -z "$before" ] || docker tag "$image" "$previous"

docker compose pull --quiet || {
  log 'Não deu para baixar. A versão atual continua.'
  exit 1
}
after=$(image_id)

if start; then
  if [ "$before" = "$after" ]; then
    log 'Já estava na versão mais nova.'
  else
    log "Atualizado: $after"
    # as versões mais velhas que a anterior ficam sem nome e ocupariam o disco
    docker image prune --force >/dev/null
  fi
  exit 0
fi

if [ -z "$before" ] || [ "$before" = "$after" ]; then
  log 'O app não respondeu. Veja o motivo com: docker logs secondbrain-app-1'
  exit 1
fi
docker tag "$previous" "$image"
if start; then
  log 'A versão nova não subiu. O app voltou para a anterior.'
else
  log 'Nem a versão nova nem a anterior responderam. Pode ser o banco ou a internet.'
fi
exit 1
