#!/bin/sh
# O servidor se atualiza sozinho: a cada 5 minutos olha a "main" no GitHub e, se a pasta backend mudou,
# publica. Com sessão ao vivo ele espera (reiniciar derruba a API por alguns segundos). Se a versão nova
# não responder, volta para a anterior.
#   Ligar (uma vez):  sudo sh ~/mestria/servidor/atualizarSozinho.sh ligar
#   Desligar:         sudo crontab -e   (apague a linha do atualizarSozinho)
#   O que aconteceu:  cat ~/mestria/atualizacao.log
set -u

DESTINO=${DESTINO:-$(cd "$(dirname "$0")/.." && pwd)}
ORIGEM=${ORIGEM:-$(dirname "$DESTINO")/mestria-src}
ESPERA=${ESPERA:-3}

registrar() { echo "$(date '+%d/%m/%Y %H:%M') $*"; }
# Roda como root (cron), mas mexe nos arquivos como o dono da pasta: senão o "git pull" à mão para de funcionar
como() { sudo -H -u "$(stat -c %U "$ORIGEM")" "$@"; }
repo() { como git -C "$ORIGEM" "$@"; }

responde() {
  for _ in 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16 17 18 19 20; do
    sleep "$ESPERA"
    docker compose exec -T api node -e "fetch('http://localhost:8080/api/saude').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))" >/dev/null 2>&1 && return 0
  done
  return 1
}

ligar() {
  linha="*/5 * * * * sh $DESTINO/servidor/atualizarSozinho.sh >> $DESTINO/atualizacao.log 2>&1"
  { crontab -l 2>/dev/null | grep -v atualizarSozinho; echo "$linha"; } | crontab -
  repo rev-parse HEAD | como tee "$DESTINO/.publicado" >/dev/null
  echo "Ligado. O servidor olha o GitHub a cada 5 minutos."
}

atualizar() {
  repo fetch -q origin main || { registrar "Não consegui falar com o GitHub"; return 1; }
  novo=$(repo rev-parse origin/main)
  publicado=$(cat "$DESTINO/.publicado" 2>/dev/null || repo rev-parse HEAD)
  [ "$novo" = "$publicado" ] && return 0
  # Só tela ou documentação: nada a publicar aqui
  if repo diff --quiet "$publicado" "$novo" -- backend; then
    echo "$novo" | como tee "$DESTINO/.publicado" >/dev/null
    return 0
  fi
  # Uma versão que já falhou não é tentada de novo: espera a próxima
  [ "$novo" = "$(cat "$DESTINO/.falhou" 2>/dev/null)" ] && return 0

  cd "$DESTINO" || return 1
  aoVivo=$(docker compose exec -T api node scripts/sessoesAoVivo.js 2>/dev/null | sed -n 's/.*AO_VIVO=\([0-9][0-9]*\).*/\1/p')
  [ -z "$aoVivo" ] && { registrar "Não consegui saber se há sessão ao vivo; tento de novo em 5 minutos"; return 1; }
  [ "$aoVivo" != 0 ] && { registrar "Há sessão ao vivo; publico quando ela terminar"; return 0; }

  registrar "Publicando $novo"
  repo merge -q --ff-only "$novo" || { registrar "A pasta $ORIGEM não está na main limpa; atualize à mão"; return 1; }
  como cp -r "$ORIGEM/backend/." "$DESTINO/"
  # Guarda a imagem que está no ar para poder voltar sem construir nada
  imagem="$(basename "$DESTINO")-api"
  docker tag "$imagem:latest" "$imagem:anterior"
  # Construir pode falhar por um tropeço da internet (Docker Hub, npm): não condena a versão
  if ! docker compose build api; then
    registrar "A construção falhou; tento de novo em 5 minutos"
    return 1
  fi
  if docker compose up -d && responde; then
    echo "$novo" | como tee "$DESTINO/.publicado" >/dev/null
    docker image prune -f >/dev/null
    registrar "Publicado"
  else
    registrar "A versão nova não respondeu; voltando para a anterior"
    echo "$novo" | como tee "$DESTINO/.falhou" >/dev/null
    repo archive "$publicado" backend | como tar -xf - --strip-components=1 -C "$DESTINO"
    docker tag "$imagem:anterior" "$imagem:latest"
    if docker compose up -d && responde; then registrar "Voltou para a versão anterior"
    else registrar "ATENÇÃO: o servidor não respondeu nem com a versão anterior"; fi
    return 1
  fi
}

# Tudo dentro de funções e com exit na mesma linha: a atualização sobrescreve este arquivo enquanto ele roda
principal() {
  if [ "${1:-}" = ligar ]; then ligar; return; fi
  # Uma de cada vez (a construção pode demorar mais que 5 minutos)
  exec 9>"$DESTINO/.atualizando"
  flock -n 9 || return 0
  atualizar
}
principal "$@"; exit
