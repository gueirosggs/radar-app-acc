#!/usr/bin/env bash
# Instalação/atualização do Radar APP/ACC numa VPS Ubuntu (24.04 ou 26.04 LTS).
# Uso (como root, no terminal da VPS):
#   git clone https://github.com/gueirosggs/radar-app-acc.git /opt/radar-app-acc
#   DOMINIO=seu.dominio bash /opt/radar-app-acc/deploy/instalar.sh
# Sem DOMINIO, usa o nome da máquina (hostname -f). Idempotente: rodar de novo atualiza.
# A chave da sala é gerada aqui, fica só em /etc/radar-app-acc/ambiente e NUNCA vai para o git.
set -euo pipefail
[ "$(id -u)" -eq 0 ] || { echo "rode como root (sudo -i)"; exit 1; }
DIR=/opt/radar-app-acc
DOMINIO="${DOMINIO:-$(hostname -f)}"
AMB=/etc/radar-app-acc/ambiente
echo "== domínio: $DOMINIO"

echo "== pacotes"
apt-get update -q
apt-get install -y -q git curl openssl ufw ca-certificates caddy nodejs npm
MAJ=$(node -p 'process.versions.node.split(".")[0]')
if [ "$MAJ" -lt 22 ]; then
  echo "== Node $MAJ < 22: instalando Node 22 (NodeSource)"
  curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
  apt-get install -y -q nodejs
fi
node -v

echo "== firewall (22, 80, 443; a 8080 fica fechada)"
ufw allow OpenSSH >/dev/null; ufw allow 80/tcp >/dev/null; ufw allow 443/tcp >/dev/null
ufw --force enable >/dev/null; ufw status | head -8

echo "== usuário de serviço"
id radar >/dev/null 2>&1 || useradd --system --home "$DIR" --shell /usr/sbin/nologin radar

echo "== código, dependências, build e testes"
cd "$DIR"
git pull --ff-only || true
npm ci --no-audit --no-fund
npm run build
npx vitest run --reporter=dot
mkdir -p node_modules/.vite node_modules/.vite-node
chown -R radar:radar node_modules/.vite node_modules/.vite-node

echo "== chave"
mkdir -p /etc/radar-app-acc
if [ ! -f "$AMB" ]; then
  CH=$(openssl rand -base64 24 | tr -d '/+=' | cut -c1-24)
  printf 'HOST=127.0.0.1\nPORTA=8080\nRADAR_CHAVE=%s\n' "$CH" > "$AMB"
  echo ">>> CHAVE DA SALA (anote; não mande por chat aberto): $CH"
else
  echo "chave já existe em $AMB (mantida)"
fi
chmod 600 "$AMB"; chown root:root "$AMB"

echo "== serviço"
install -m 644 deploy/radar-app-acc.service /etc/systemd/system/radar-app-acc.service
systemctl daemon-reload
systemctl enable radar-app-acc >/dev/null
systemctl restart radar-app-acc

echo "== HTTPS (Caddy)"
sed "s/radar.exemplo.com.br/$DOMINIO/" deploy/Caddyfile.exemplo > /etc/caddy/Caddyfile
caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile >/dev/null
systemctl enable caddy >/dev/null
systemctl reload caddy || systemctl restart caddy

echo "== verificação"
sleep 3
systemctl is-active radar-app-acc
curl -fsS http://127.0.0.1:8080/rede.json && echo
echo "Pronto: https://$DOMINIO/  (o certificado pode levar ~1 min na primeira vez)"
echo "Logs: journalctl -u radar-app-acc -f   |   journalctl -u caddy -f"
