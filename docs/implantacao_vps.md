# Implantação em VPS (telas em rede pela internet)

Objetivo: instrutor e participantes (ex.: ex-ATCO do APP-SP em casa) abrem o simulador pelo navegador em
`https://<domínio>/`, com HTTPS e WebSocket seguro (wss). A VPS só serve a página e repassa mensagens; a
simulação roda no navegador do instrutor (`docs/varias_telas.md`). **Nada de dado operacional real**: espaço
ilustrativo, tráfego e frequências fictícios; nenhum dado pessoal no servidor.

Arquivos de apoio em `deploy/`: `radar-app-acc.service` (systemd), `Caddyfile.exemplo` (HTTPS e proxy),
`ambiente.exemplo` (variáveis; o arquivo real fica fora do git).

## 1. Requisitos

- VPS Linux (referência: Ubuntu 24.04 LTS), 1 vCPU e 1 GB RAM bastam (o servidor só repassa mensagens;
  medido: 0,24 ms de mediana por mensagem em `tests/ref/bench_rede_depois.txt`).
- Um domínio (ou subdomínio) apontando para o IP da VPS (registro DNS A/AAAA).
- Node.js 22 LTS e Caddy 2 (HTTPS automático; documentação oficial: caddyserver.com/docs).

## 2. Preparar o sistema

```bash
sudo apt update && sudo apt upgrade -y
sudo ufw allow OpenSSH && sudo ufw allow 80/tcp && sudo ufw allow 443/tcp && sudo ufw enable
sudo useradd --system --home /opt/radar-app-acc --shell /usr/sbin/nologin radar
```
Node 22: instalar pelo repositório oficial NodeSource ou pelo gerenciador da distribuição (conferir versão ≥ 22).
Caddy: instalar pelo repositório oficial (caddyserver.com/docs/install). A porta 8080 **não** é aberta no
firewall: só o Caddy fala com ela, em 127.0.0.1.

## 3. Código e build

```bash
sudo git clone https://github.com/<conta>/radar-app-acc.git /opt/radar-app-acc
cd /opt/radar-app-acc && sudo npm ci && sudo npm run build && sudo npm test
sudo mkdir -p node_modules/.vite node_modules/.vite-node && sudo chown -R radar:radar node_modules/.vite node_modules/.vite-node
```

## 4. Chave e serviço

```bash
sudo mkdir -p /etc/radar-app-acc
sudo cp deploy/ambiente.exemplo /etc/radar-app-acc/ambiente
sudo chmod 600 /etc/radar-app-acc/ambiente
sudoedit /etc/radar-app-acc/ambiente        # RADAR_CHAVE = saída de: openssl rand -base64 24
sudo cp deploy/radar-app-acc.service /etc/systemd/system/
sudo systemctl daemon-reload && sudo systemctl enable --now radar-app-acc
systemctl status radar-app-acc              # deve mostrar "porta 8080 (com chave)"
```

## 5. HTTPS (Caddy)

Copiar o bloco de `deploy/Caddyfile.exemplo` para `/etc/caddy/Caddyfile`, trocar o domínio e:
```bash
sudo systemctl reload caddy
```
O Caddy obtém e renova o certificado sozinho. Recomendado: ligar o `basic_auth` do exemplo (senha da página),
além da chave da sala — assim nem a página fica aberta a quem tiver só o endereço.

## 6. Uso na sessão de treino

1. Instrutor abre `https://<domínio>/`, escolhe espaço (ex.: TMA-SP anos 2000) e o seu console.
2. **Telas de setor → Rede**: sala (ex.: `turma-0912`) e a chave do arquivo `ambiente`; **Ligar rede**.
3. Para cada participante: escolhe o setor ou agrupamento, copia o link e envia; a chave vai por outro meio.
4. Ao terminar: trocar a chave (`sudoedit` + `sudo systemctl restart radar-app-acc`).

## 7. Atualizar

```bash
cd /opt/radar-app-acc && sudo git pull && sudo npm ci && sudo npm run build && sudo npm test
sudo systemctl restart radar-app-acc
```

## 8. Segurança (resumo)

- HTTPS obrigatório na internet (Caddy); a chave nunca vai no link nem no repositório.
- Servidor sem estado: não grava conteúdo; só registra contagem de conexões por sala (`journalctl -u radar-app-acc`).
- Limites do servidor (tamanho de mensagem, conexões por sala, bloqueio de tentativas): `docs/manual_tecnico.md` §1.
- Serviço sem privilégios (usuário `radar`, `ProtectSystem=strict`, sem acesso a /home).
- Fichas de avaliação continuam no tablet (F4: dados pessoais em serviço separado); a VPS não guarda fichas.

## Pendente para publicar

- Domínio e acesso à VPS (o deploy é feito pelo usuário ou com acesso dado numa sessão própria; credenciais
  nunca no chat nem no repositório).
- Decidir se a página fica com `basic_auth` (recomendado).
