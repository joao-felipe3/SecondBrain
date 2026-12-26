# Baixa a versão mais nova do app. Se ela não subir, volta para a anterior.
# Roda toda madrugada pelo Agendador de Tarefas, e à mão quando você quiser (guia em Project/DEPLOY.md).
$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot

function Write-Log($text) {
  $line = "$(Get-Date -Format 'yyyy-MM-dd HH:mm') $text"
  Write-Host $line
  Add-Content -Path update.log -Value $line -Encoding UTF8
}

function Start-App {
  # espera o app responder: é a mesma conferência de saúde que está na imagem
  docker compose up -d --wait --wait-timeout 180 | Out-Host
  return $LASTEXITCODE -eq 0
}

$image = docker compose config --images
if ($LASTEXITCODE -ne 0) {
  Write-Log 'Nada mudou: confira o arquivo .env e se o Docker está aberto.'
  exit 1
}
$before = docker images --no-trunc --quiet $image
docker compose pull --quiet
if ($LASTEXITCODE -ne 0) {
  Write-Log 'Não deu para baixar. A versão atual continua.'
  exit 1
}
$after = docker images --no-trunc --quiet $image

if (Start-App) {
  if ($before -eq $after) { Write-Log 'Já estava na versão mais nova.' }
  else {
    Write-Log "Atualizado: $after"
    # a imagem anterior fica sem nome e ocuparia o disco
    docker image prune --force | Out-Null
  }
  exit 0
}

if (-not $before -or $before -eq $after) {
  Write-Log 'O app não respondeu. Veja o motivo com: docker compose logs'
  exit 1
}
docker tag $before $image
if (Start-App) { Write-Log 'A versão nova não subiu. O app voltou para a anterior.' }
else { Write-Log 'Nem a versão nova nem a anterior responderam. Pode ser o banco ou a internet.' }
exit 1
