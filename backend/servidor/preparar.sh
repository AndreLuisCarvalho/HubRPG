#!/bin/sh
# Prepara um Ubuntu novo do Lightsail: Docker, 1 GB de memória extra (swap) e atualizações de segurança automáticas.
# Roda UMA vez, no servidor:  sh preparar.sh
set -e

if ! command -v docker >/dev/null 2>&1; then
  curl -fsSL https://get.docker.com | sudo sh
fi
sudo usermod -aG docker "$USER"

if [ ! -f /swapfile ]; then
  sudo fallocate -l 1G /swapfile
  sudo chmod 600 /swapfile
  sudo mkswap /swapfile
  sudo swapon /swapfile
  echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab >/dev/null
fi

sudo apt-get install -y unattended-upgrades
echo "Pronto. Saia e entre de novo no servidor (para o Docker valer sem sudo)."
