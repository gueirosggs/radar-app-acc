#!/usr/bin/env bash
# Instalação/atualização do Radar APP/ACC numa VPS Ubuntu (24.04 ou 26.04 LTS).
# Uso (como root, no terminal da VPS):
#   git clone https://github.com/gueirosggs/radar-app-acc.git /opt/radar-app-acc
#   DOMINIO=seu.dominio bash /opt/radar-app-acc/deploy/instalar.sh
# Sem DOMINIO, usa o nome da máquina (hostname -f). Idempotente: rodar de novo atualiza.
# Variáveis opcionais: USUARIO_PAGINA (padrão treino), NOVA_SENHA=1 (gera nova senha da página).
# A chave da sala e a senha da página são geradas aqui, fica só em /etc/radar-app-acc/ambiente e nunca vão para o git (a senha fica só como hash).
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
# atualizar o código ANTES de rodar este script: git -C /opt/radar-app-acc pull (o bash lê o script aos poucos)
npm ci --no-audit --no-fund
npm run build
npx vitest run --reporter=dot
mkdir -p node_modules/.vite node_modules/.vite-node node_modules/.vite-temp
chown -R radar:radar node_modules/.vite node_modules/.vite-node node_modules/.vite-temp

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

echo "== senha da página"
# Login HTTP básico na página inteira. O WebSocket /espelho fica fora dele (já exige a chave da sala),
# porque nem todo navegador reenvia o login básico no WebSocket.
HASH=/etc/radar-app-acc/pagina.hash
USUARIO="${USUARIO_PAGINA:-treino}"
if [ ! -f "$HASH" ] || [ "${NOVA_SENHA:-0}" = 1 ]; then
  SENHA=$(openssl rand -base64 18 | tr -d '/+=' | cut -c1-16)
  printf '%s %s\n' "$USUARIO" "$(caddy hash-password --plaintext "$SENHA")" > "$HASH"
  echo ">>> PÁGINA: usuário $USUARIO  senha $SENHA  (anote; só aparece agora)"
else
  echo "senha da página mantida (NOVA_SENHA=1 gera outra)"
fi
chmod 600 "$HASH"; chown root:root "$HASH"
# Caddy 2.8+ usa basic_auth; versões anteriores, basicauth
VER=$(caddy version | sed -E 's/^v?([0-9]+)\.([0-9]+).*/\1 \2/')
set -- $VER
if [ "${1:-0}" -gt 2 ] 2>/dev/null || { [ "${1:-0}" -eq 2 ] 2>/dev/null && [ "${2:-0}" -ge 8 ] 2>/dev/null; }; then DIR_AUTH=basic_auth; else DIR_AUTH=basicauth; fi

echo "== HTTPS (Caddy)"
gerar_caddy() {
cat > /etc/caddy/Caddyfile <<CADDY
# Gerado por deploy/instalar.sh — não editar à mão (rodar o script de novo)
$DOMINIO {
	encode gzip
	header {
		Strict-Transport-Security "max-age=31536000"
		X-Content-Type-Options "nosniff"
		X-Frame-Options "DENY"
		Referrer-Policy "no-referrer"
	}
	@pagina not path /espelho
	$1 @pagina {
		$(cat "$HASH")
	}
	reverse_proxy 127.0.0.1:8080
}
CADDY
}
gerar_caddy "$DIR_AUTH"
if ! caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile >/dev/null 2>&1; then
  # versão do Caddy não reconheceu a diretiva: tenta o outro nome antes de desistir
  [ "$DIR_AUTH" = basic_auth ] && DIR_AUTH=basicauth || DIR_AUTH=basic_auth
  gerar_caddy "$DIR_AUTH"
  caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile
fi
echo "diretiva de senha: $DIR_AUTH ($(caddy version | cut -d' ' -f1))"
systemctl enable caddy >/dev/null
systemctl reload caddy || systemctl restart caddy

echo "== verificação"
sleep 3
systemctl is-active radar-app-acc
curl -fsS http://127.0.0.1:8080/rede.json && echo
echo "Pronto: https://$DOMINIO/  (usuário $USUARIO + senha da página; certificado pode levar ~1 min)"
echo "Logs: journalctl -u radar-app-acc -f   |   journalctl -u caddy -f"
