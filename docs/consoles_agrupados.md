# Console com vários setores (agrupamento) — APP-SP 2000 e setorizado

Pedido (08/12/2026): ao escolher o APP-SP, poder escolher os setores; cada setor vai para um console (6 no
APP-SP 2000), ou tudo num console só, ou variações para treinar alimentação, cruzamentos e finais. O
controlador fica com um ou mais setores; o resto segue no automático.

## Como usar (painel → Posição)

- **Um setor**: ex. "APP-SP S4". Os outros 5 setores do APP-SP e os ACC ficam automáticos.
- **Setores agrupados num console** (prontos, por espaço aéreo):

| Espaço | Agrupamento | Setores | Treina |
|---|---|---|---|
| TMA-SP 2000 | APP-SP completo (console único) | S1 S2 S3 S4 S5 VFR | visão geral, tráfego baixo |
| TMA-SP 2000 | Alimentação | S1 + S2 | sequenciamento nas alimentações sul e norte |
| TMA-SP 2000 | Cruzamentos | S1 + S2 + S3 | chegada × saída (cruzamento de níveis) |
| TMA-SP 2000 | Finais | S4 + S5 | finais simultâneas Guarulhos e Congonhas |
| TMA-SP 2000 | IFR completo sem VFR | S1 a S5 | IFR com o VFR automático |
| Setorizado | APP-SP / ACC-CW / ACC-BS completos; ACC-CW baixo (1+3) e alto (2+4) | — | agrupamento por camada |

- **Monte o seu**: com um setor escolhido, aparecem as caixas **Setores no meu console** (setores do mesmo
  órgão). Marcar soma o setor ao console; desmarcar devolve ao automático.
- **Várias pessoas**: cada console (um setor ou um agrupamento) pode ir para outra tela ou outro computador
  (Telas de setor; `docs/varias_telas.md`). Os agrupamentos aparecem também nessa lista.

## Regras no simulador

- Console = setores separados por " + " (ex.: `APP-SP S4 + APP-SP S5`), em `cfg.operador`, nas telas de setor e
  no endereço (`#setor?c=…`). `setoresDoConsole`, `juntarConsole` em `core/cenario.ts`.
- **Passagem interna**: entre setores do mesmo console, a transferência é automática ao cruzar o limite
  (oferta, aceite e comunicação no mesmo segundo), registrada na linha do tempo com `interno`. Na sala real,
  setores agrupados funcionam como um só setor; não há coordenação consigo mesmo.
- **Para fora do console**: handoff à mão, como antes. A ação no painel/menu age com o setor certo do
  agrupamento (aceitar: o setor que recebeu a oferta; oferecer: o setor que tem o controle).
- **Frequências acopladas**: o console mostra as frequências dos setores (`121,225/122,575`); o pseudopiloto
  atende as aeronaves na frequência de qualquer setor do console.
- **Setores automáticos**: seguem o plano de voo do simulador (portões de chegada, saídas, IF/final) e
  transferem sozinhos; o instrutor (posição "Todas") pode vetorar qualquer aeronave.
  Observação: os procedimentos são **ilustrativos** (portões a 45 NM, saídas por setor, IF a 15 NM); SID, STAR
  e IAC reais ficam para a Fase 2 (decisão de 08/12/2026), com fonte AIP/cartas vigentes.

## Limites conhecidos

- Os agrupamentos prontos e os nomes de exercício são escolha de projeto, **a validar** com o instrutor.
- Na variante 2000, as finais circulares ainda fazem passagens S5→S4 em algumas chegadas a SBGR 10L
  (limitação já registrada em `docs/variante_tma_sp_2000.md`); com S4+S5 no mesmo console isso vira
  passagem interna.
