# Várias telas: setores de ACC e APP em janelas separadas

Pedido (08/12/2026): "permitir que eu selecione ou abra em mais telas os ACCs (setores) e os APPs (setores)".

## Como usar

1. Na tela do instrutor, escolha o **Setorização** (ex.: "Setorizado" ou "TMA-SP anos 2000").
2. Na seção **Telas de setor**, escolha o setor (lista com a frequência fictícia) e clique em **Abrir em nova tela**.
3. Arraste a nova janela para outro monitor. Repita para cada setor.
4. Cada tela aberta torna o setor **humano**: ele deixa de ser automático (não aceita/transfere sozinho).
   Fechada a janela, o setor volta ao automático (na hora, ou em até `REPLICA_SILENCIO_MS` se a aba cair sem aviso).
5. Na tela de setor, a **Posição** pode ser trocada; a lista acompanha o espaço do instrutor.

A tela de setor mostra radar, comandos, strips, seleção, alertas, linha do tempo e o menu do botão direito.
Ela **não** mostra tempo/tráfego, espaço aéreo, varredura, curva, fase do corredor, roteiros, demanda, ficha e
pseudopiloto: isso é do instrutor. Também pode ser aberta pelo endereço `…/#setor?c=ACC-CW%203`.

## Como funciona (`core/espelho.ts`)

Lockstep determinístico por diário (sem envio de estado):

- A tela do instrutor (**mestre**) roda a simulação atrás de um Proxy que registra as chamadas que mudam o
  estado (`METODOS_DIARIO`: `passo1s`, `instruir`, `handoff`, `marcarConflito`, `pedidoFalado`, `setFase`) e as
  mudanças de `cfg`. Cada entrada vai ao canal `CANAL_ESPELHO` (BroadcastChannel).
- A tela de setor (**réplica**) recria a simulação com a mesma configuração e semente, refaz o diário inteiro
  (entra atrasada sem problema) e aplica cada entrada nova. O motor é determinístico (semente), então as
  posições ficam idênticas — o teste `tests/espelho.test.ts` compara posições, níveis, estados de handoff e log.
- Ações do controlador na réplica (comando, menu, handoff) viram **pedido** ao mestre; a cópia local muda
  quando a entrada volta pelo diário. A resposta imediata na réplica é "enviado à tela do instrutor".
- `cfg.consolesHumanos` = console do mestre + consoles das réplicas vivas (sinal `vivo` a cada 3 s).
  `automatico(o)` usa essa lista; sem espelho, vale o comportamento anterior (só o console do operador é humano).
- Reiniciar, trocar espaço ou roteiro no mestre abre **nova época**: as réplicas recomeçam do zero.

## Em rede: outros computadores (`npm run servidor`)

Para participantes em outros computadores (ex.: o grupo de ex-ATCO do APP-SP), a tela do instrutor e as telas
de setor conversam por um servidor WebSocket que só repassa mensagens (`tools/servidor_rede.ts`).

1. No computador do instrutor: `npm run build`, depois suba o servidor com a chave combinada (não fica em
   arquivo nem no repositório):
   - só este computador (teste): `npm run servidor`
   - rede local: `HOST=0.0.0.0 RADAR_CHAVE=<chave> npm run servidor` (Windows PowerShell:
     `$env:HOST='0.0.0.0'; $env:RADAR_CHAVE='<chave>'; npm run servidor`). Fora de 127.0.0.1 a chave é obrigatória.
   O servidor mostra os endereços (`http://<IP>:8080/`). Libere a porta no firewall do computador.
2. O instrutor abre esse endereço, em **Telas de setor → Rede** informa a sala e a chave e clica **Ligar rede**.
3. Escolhe o setor: aparece o **link do setor** (`…/#setor?c=APP-SP%20S1&sala=treino`). Envia o link a cada
   participante e a chave em separado (outro meio).
4. O participante abre o link e digita a chave (fica só naquela aba). A tela entra quando o instrutor estiver ligado.

Comportamento: a sala isola turmas; chave errada é recusada (5 erros por IP em 1 min bloqueiam por 1 min);
conexão que cai volta sozinha (1, 2, 4… até 15 s) e pede o diário inteiro; mensagem perdida é detectada pelo
número de sequência e também provoca a ressincronização. O servidor não guarda nem registra o conteúdo.

**Internet** (participantes em casa): o servidor não tem TLS. Ponha um proxy reverso com HTTPS na frente
(ex.: Caddy, nginx) ou use uma VPN; sem isso a chave e o tráfego vão em claro. Não exponha a porta 8080
diretamente na internet. A página publicada no Claude (artifact) não acessa o servidor: a rede só funciona
com a página aberta pelo endereço do servidor (ela confere `rede.json`).

## Limites (conhecidos)

- Sem rede: mesmo navegador e mesmo computador (BroadcastChannel). Vários monitores: sim.
- Com rede: depende do computador do instrutor ligado; se ele cair, as telas param até ele voltar (a simulação
  só existe lá).
- O instrutor manda no tempo: pausar/acelerar vale para todas as telas.
- A resposta a um comando na réplica não traz a validação do motor (ex.: nível fora do envelope); o resultado
  real aparece na linha do tempo quando a entrada volta.
- O registro de quem instruiu fica com o console da réplica (`por`), útil para a ficha.

## Parâmetros

Ver `docs/manual_tecnico.md` §1 (linhas "Várias telas").

## Painel técnico em janela separada (11/12/2026)

Pedido: separar a visualização radar dos dados técnicos.

- Na tela do instrutor, o botão **Painel em nova janela** (no cabeçalho) leva o painel inteiro para outra janela, que pode ir para o segundo monitor. A janela principal fica só com o radar, em tela cheia.
- **Voltar o painel** ou fechar a janela devolve o painel para o lado do radar.
- É o mesmo painel, não uma cópia: os ouvintes e a simulação continuam na janela do radar. Não há segunda simulação nem sincronização.
- O tema acompanha a janela principal.
- Limite: o navegador libera o som do alarme por janela, então é preciso clicar uma vez na janela do radar.
- Código: `ui/painel_janela.ts`. Teste no navegador: 10/10 (painel sai e volta, radar 1.260 → 1.600 px, comandos e ocorrências funcionando no painel destacado).
- Base: separação entre a tela de situação e os dados de apoio, como nas posições de controle e de supervisão (`docs/gerencia_supervisor.md`). Tamanho da janela (440 × 900 px): escolha de projeto.
