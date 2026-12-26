#!/bin/sh
# Troca a versão do app em casa. Guia em Project/DEPLOY.md.
#   update.sh            baixa a mais nova; se ela não subir, volta para a que estava
#   update.sh anterior   volta para a de antes, e fica nela até alguém rodar `update.sh`
#   update.sh noite      o que o Ubuntu roda toda madrugada
set -eu
cd "$(dirname "$0")"

current=secondbrain-current
previous=secondbrain-previous
# enquanto este arquivo existir, a madrugada não troca a versão
held=held

log() {
  echo "$(date '+%Y-%m-%d %H:%M') $1" | tee -a update.log
}

# espera o app responder: é a mesma conferência de saúde que está na imagem
start() {
  docker compose up -d --wait --wait-timeout 180
}

image_id() {
  docker image inspect -f '{{.Id}}' "$1" 2>/dev/null || true
}

image=$(docker compose config --images) || {
  log 'Nada mudou: confira o app.env e o compose.yml.'
  exit 1
}
before=$(image_id "$image")

case "${1:-}" in
  '') rm -f "$held" ;;
  noite)
    if [ -e "$held" ]; then
      log 'Nada mudou: o app fica na versão anterior até você atualizar.'
      exit 0
    fi
    ;;
  anterior)
    if [ -z "$(image_id "$previous")" ] || [ "$(image_id "$previous")" = "$before" ]; then
      log 'Nada mudou: não há outra versão guardada.'
      exit 1
    fi
    # as duas trocam de lugar: repetir o comando desfaz
    docker tag "$image" "$current"
    docker tag "$previous" "$image"
    docker tag "$current" "$previous"
    touch "$held"
    start || {
      log 'A versão anterior não respondeu. Veja o motivo com: docker logs secondbrain-app-1'
      exit 1
    }
    log 'O app voltou para a versão anterior e fica nela até você atualizar.'
    exit 0
    ;;
  *)
    echo "Uso: update.sh [anterior]" >&2
    exit 2
    ;;
esac

# com nome próprio, a versão atual não some quando a nova chega
[ -z "$before" ] || docker tag "$image" "$current"

docker compose pull --quiet || {
  log 'Não deu para baixar. A versão atual continua.'
  exit 1
}
after=$(image_id "$image")

if start; then
  if [ "$before" = "$after" ]; then
    log 'Já estava na versão mais nova.'
  else
    log "Atualizado: $after"
    [ -z "$before" ] || docker tag "$current" "$previous"
    # as versões mais velhas que a anterior ficam sem nome e ocupariam o disco
    docker image prune --force >/dev/null
  fi
  exit 0
fi

if [ -z "$before" ] || [ "$before" = "$after" ]; then
  log 'O app não respondeu. Veja o motivo com: docker logs secondbrain-app-1'
  exit 1
fi
docker tag "$current" "$image"
if start; then
  log 'A versão nova não subiu. O app voltou para a anterior.'
else
  log 'Nem a versão nova nem a anterior responderam. Pode ser o banco ou a internet.'
fi
exit 1
