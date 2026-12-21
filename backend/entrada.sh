#!/bin/sh
# Se há um banco copiado esperando (scripts/baixarDoTurso.js), ele entra no lugar do atual antes do servidor abrir.
# O banco anterior fica guardado como hubrpg.sqlite.anterior até a próxima troca.
if [ -f /data/hubrpg.sqlite.novo ]; then
  rm -f /data/hubrpg.sqlite-wal /data/hubrpg.sqlite-shm /data/hubrpg.sqlite-journal
  if [ -f /data/hubrpg.sqlite ]; then
    mv -f /data/hubrpg.sqlite /data/hubrpg.sqlite.anterior
  fi
  mv /data/hubrpg.sqlite.novo /data/hubrpg.sqlite
  echo "Banco copiado do Turso colocado no lugar."
fi
exec node src/server.js
