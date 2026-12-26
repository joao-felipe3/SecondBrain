#!/usr/bin/env bash
# Envia ao Heroku a imagem `secondbrain`, já montada e testada pelo build.yml, e confere se o app subiu.
# Precisa de HEROKU_APP (nome do app) e HEROKU_API_KEY.
set -euo pipefail
: "${HEROKU_APP:?falta HEROKU_APP}" "${HEROKU_API_KEY:?falta HEROKU_API_KEY}"

registry=registry.heroku.com
image="$registry/$HEROKU_APP/web"
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
# a chave vai por arquivo, para não aparecer na lista de processos
printf 'header = "Authorization: Bearer %s"\n' "$HEROKU_API_KEY" >"$work/api"
printf 'user = "_:%s"\n' "$HEROKU_API_KEY" >"$work/registry"

api() { # método, caminho, corpo
  curl -sS --fail-with-body --retry 3 -K "$work/api" -X "$1" "https://api.heroku.com/apps/$HEROKU_APP$2" \
    -H "Accept: application/vnd.heroku+json; version=3${4:-}" \
    -H 'Content-Type: application/json' ${3:+-d "$3"}
}

# app criado pela página do Heroku não nasce pronto para imagens
api PATCH '' '{"build_stack":"container"}' >"$work/app"
url=$(jq -er .web_url "$work/app")

docker login -u _ --password-stdin "$registry" <<<"$HEROKU_API_KEY"
docker tag secondbrain "$image"
docker push "$image"

# o Heroku pede o número da imagem que está no registro, que pode não ser o do Docker daqui
digest=$(curl -sS --fail-with-body --retry 3 -K "$work/registry" \
  -H 'Accept: application/vnd.docker.distribution.manifest.v2+json, application/vnd.oci.image.manifest.v1+json' \
  "https://$registry/v2/$HEROKU_APP/web/manifests/latest" | jq -er .config.digest)
api PATCH /formation \
  "{\"updates\":[{\"type\":\"web\",\"docker_image\":\"$digest\",\"size\":\"basic\",\"quantity\":1}]}" \
  .docker-releases >/dev/null

echo "Enviado. Esperando $url responder."
# a versão anterior ainda responde por alguns segundos
sleep 20
for _ in $(seq 1 30); do
  if curl -fsS "${url%/}/api/health"; then exit 0; fi
  sleep 5
done
echo "O app não respondeu. Veja o log em https://dashboard.heroku.com/apps/$HEROKU_APP/logs" >&2
exit 1
