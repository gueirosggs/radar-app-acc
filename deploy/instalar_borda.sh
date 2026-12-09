#!/usr/bin/env bash
# Instalação para VPS que JÁ TEM um proxy de borda Caddy em Docker ocupando 80/443 (ex.: container borda-caddy).
# O radar roda num container na rede do proxy e ganha um bloco próprio no Caddyfile da borda.
# Não mexe em firewall nem nos outros sites: faz cópia do Caddyfile, valida antes de recarregar
# e restaura a cópia se a validação falhar.
# Uso (root):  git -C /opt/radar-app-acc pull
#              DOMINIO=radar.exemplo.org bash /opt/radar-app-acc/deploy/instalar_borda.sh
# Opcionais: BORDA (container do proxy, padrão borda-caddy), REDE_BORDA (rede Docker; padrão: a do proxy),
#            USUARIO_PAGINA (padrão treino), NOVA_SENHA=1, NOVA_CHAVE=1.
set -euo pipefail
[ "$(id -u)" -eq 0 ] || { echo "rode como root"; exit 1; }
: "${DOMINIO:?defina DOMINIO=radar.seu.dominio}"
DIR=/opt/radar-app-acc; cd "$DIR"
BORDA="${BORDA:-borda-caddy}"
AMB=/etc/radar-app-acc/ambiente; HASH=/etc/radar-app-acc/pagina.hash
USUARIO="${USUARIO_PAGINA:-treino}"
CRED=/root/radar-credenciais.txt   # chave e senha novas vão só para este arquivo (600), nunca para a tela
umask 077

echo "== proxy de borda: $BORDA"
docker inspect "$BORDA" >/dev/null
REDE="${REDE_BORDA:-$(docker inspect -f '{{range $k,$v := .NetworkSettings.Networks}}{{$k}} {{end}}' "$BORDA" | awk '{print $1}')}"
CF=$(docker inspect -f '{{range .Mounts}}{{if eq .Destination "/etc/caddy/Caddyfile"}}{{.Source}}{{end}}{{end}}' "$BORDA")
if [ -z "$CF" ]; then
  D=$(docker inspect -f '{{range .Mounts}}{{if eq .Destination "/etc/caddy"}}{{.Source}}{{end}}{{end}}' "$BORDA")
  [ -n "$D" ] && CF="$D/Caddyfile"
fi
[ -n "$CF" ] && [ -f "$CF" ] || { echo "não achei o Caddyfile da borda montado em /etc/caddy; me envie: docker inspect $BORDA --format '{{json .Mounts}}'"; exit 1; }
echo "rede: $REDE | Caddyfile: $CF"

echo "== desligando a instalação anterior no host (se houver)"
systemctl disable --now radar-app-acc 2>/dev/null || true
systemctl disable --now caddy 2>/dev/null || true

echo "== chave da sala"
mkdir -p /etc/radar-app-acc
if [ ! -f "$AMB" ] || [ "${NOVA_CHAVE:-0}" = 1 ]; then
  CH=$(openssl rand -base64 24 | tr -d '/+=' | cut -c1-24)
  printf 'HOST=0.0.0.0\nPORTA=8080\nRADAR_CHAVE=%s\n' "$CH" > "$AMB"
  printf 'CHAVE DA SALA: %s   (gerada %s)\n' "$CH" "$(date '+%F %T')" >> "$CRED"
  echo "chave nova gravada em $CRED"
else echo "chave mantida (NOVA_CHAVE=1 gera outra)"; fi
chmod 600 "$AMB"

echo "== senha da página"
if [ ! -f "$HASH" ] || [ "${NOVA_SENHA:-0}" = 1 ]; then
  SENHA=$(openssl rand -base64 18 | tr -d '/+=' | cut -c1-16)
  printf '%s %s\n' "$USUARIO" "$(docker exec "$BORDA" caddy hash-password --plaintext "$SENHA")" > "$HASH"
  printf 'PÁGINA: usuário %s  senha %s   (gerada %s)\n' "$USUARIO" "$SENHA" "$(date '+%F %T')" >> "$CRED"
  echo "senha nova gravada em $CRED"
else echo "senha mantida (NOVA_SENHA=1 gera outra)"; fi
chmod 600 "$HASH"

echo "== container do radar (build + testes de tipo no build)"
REDE_BORDA="$REDE" docker compose -f deploy/docker-compose.yml up -d --build
OK=0
for i in $(seq 1 15); do  # até ~30 s para o servidor subir
  if docker exec "$BORDA" wget -qO- http://radar-app-acc:8080/rede.json 2>/dev/null; then echo; OK=1; break; fi
  sleep 2
done
[ "$OK" = 1 ] || { echo "proxy não alcança o radar (Caddyfile da borda NÃO foi alterado)"; docker ps -a --filter name=radar-app-acc --format '{{.Status}}'; docker logs --tail 30 radar-app-acc; exit 1; }

echo "== bloco no Caddyfile da borda"
BAK="$CF.bak-radar-$(date +%Y%m%d%H%M%S)"; cp -a "$CF" "$BAK"
gerar() {  # $1 = diretiva de senha
  awk '/^# >>> radar-app-acc/{f=1} !f{print} /^# <<< radar-app-acc/{f=0}' "$BAK"
  cat <<BLOCO

# >>> radar-app-acc — gerado por deploy/instalar_borda.sh (rodar de novo para alterar)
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
	reverse_proxy radar-app-acc:8080
}
# <<< radar-app-acc
BLOCO
}
valida() { docker exec "$BORDA" caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile >/dev/null 2>&1; }
# cat > mantém o mesmo inode (necessário quando o Caddyfile é montado como arquivo único)
gerar basic_auth > /tmp/radar-cf.$$ && cat /tmp/radar-cf.$$ > "$CF"
if ! valida; then
  gerar basicauth > /tmp/radar-cf.$$ && cat /tmp/radar-cf.$$ > "$CF"
  if ! valida; then
    cat "$BAK" > "$CF"; rm -f /tmp/radar-cf.$$
    echo "Caddyfile inválido: cópia original restaurada ($BAK). Erro:"
    gerar basicauth > /tmp/radar-cf.$$; docker exec -i "$BORDA" sh -c 'cat > /tmp/t && caddy validate --config /tmp/t --adapter caddyfile' < /tmp/radar-cf.$$ || true
    rm -f /tmp/radar-cf.$$; exit 1
  fi
fi
rm -f /tmp/radar-cf.$$
docker exec "$BORDA" caddy reload --config /etc/caddy/Caddyfile --adapter caddyfile
echo "Caddyfile atualizado (cópia anterior: $BAK)"

echo "== verificação"
sleep 5
docker ps --filter name=radar-app-acc --format '{{.Names}} {{.Status}}'
echo "Pronto: https://$DOMINIO/  (usuário $USUARIO + senha da página; certificado pode levar ~1 min)"
[ -f "$CRED" ] && echo "Credenciais: cat $CRED  (não mande print; apague o arquivo depois de anotar: rm $CRED)"
echo "Logs: docker logs -f radar-app-acc   |   docker logs --tail 50 $BORDA"
