# Várias telas: setores de ACC e APP em janelas separadas

Pedido (08/12/2026): "permitir que eu selecione ou abra em mais telas os ACCs (setores) e os APPs (setores)".

## Como usar

1. Na tela do instrutor, escolha o **Espaço aéreo** (ex.: "Setorizado" ou "TMA-SP anos 2000").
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

## Limites (conhecidos)

- Mesmo navegador e mesmo computador (BroadcastChannel). Vários monitores: sim. Outro computador na rede:
  não — exigiria um servidor (WebSocket) e fica para decisão futura.
- O instrutor manda no tempo: pausar/acelerar vale para todas as telas.
- A resposta a um comando na réplica não traz a validação do motor (ex.: nível fora do envelope); o resultado
  real aparece na linha do tempo quando a entrada volta.
- O registro de quem instruiu fica com o console da réplica (`por`), útil para a ficha.

## Parâmetros

Ver `docs/manual_tecnico.md` §1 (linhas "Várias telas").
