# Cenários prontos FO-01 a FO-06

Fase 1: tráfego, indicativos e geometria **fictícios e ilustrativos**. Nada aqui é procedimento publicado.
As métricas são **evidência para o instrutor**; nenhum número reprova sozinho (módulo, seção 0).

Código: `core/roteiro.ts` (roteiros), `core/cenario.ts` (`roteiro` na configuração, agenda de entrada,
acompanhamento), `assessment/metricas_roteiro.ts` (métricas), `ui/roteiro_ui.ts` (painel).
Parâmetros: `docs/manual_tecnico.md` §8.

## 1. Como funciona

- No painel, seção **Cenários prontos**: escolher o exercício e **Iniciar**. O console do aluno passa a ser o
  sugerido pelo roteiro (pode ser trocado depois em "Console").
- O roteiro troca a mistura aleatória por uma **lista fixa** de aeronaves, cada uma com hora de entrada. Quem
  termina a rota **sai** (não reentra, ao contrário da mistura livre).
- **Mistura livre** volta ao cenário de sempre. "Reiniciar" refaz o mesmo roteiro.
- As métricas aparecem no painel a cada 2 s e saem no arquivo de evidências (seção Ficha de instrução →
  Exportar evidências). A ficha do tablet mostra uma tabela "Métricas do cenário pronto" quando o arquivo vem
  de um roteiro.

Tipos de item do roteiro:

| Tipo | O que gera | Uso |
|---|---|---|
| `reta` | voo reto que passa por um ponto, com rumo magnético, X s depois de entrar; nível inicial, no ponto e final | conflitos com hora marcada (FO-01, FO-03, FO-06) |
| `chegada` | chegada pela rota de sempre, portão fixo | convergência, fila, excesso (FO-02, FO-04, FO-05) |
| `partida` | partida pela SID ilustrativa, portão de saída fixo | coordenação APP → ACC (FO-06) |

O início do item `reta` é calculado para trás com a TAS programada do tipo, sem vento. Com mudança de nível ou
vento, o encontro não é exato. Isso é aceitável: o objetivo é criar a situação, e os testes conferem que ela
acontece (`tests/roteiros.test.ts`).

## 2. Os roteiros

Cada FO tem 3 passos, seguindo a coluna "progressão" do catálogo. `conflitos` em `core/roteiro.ts` é o
gabarito: os pares que o roteiro faz perder separação. O teste confere que todos acontecem sem ação do aluno
e, no FO-01, que só eles alertam.

### 2.1 Passo 1

| Id | Console | Tráfego | Situação criada | Sem ação do aluno (teste) |
|---|---|---|---|---|
| FO-01-1 | nenhum (observação) | 5 sobrevoos no ACC-BS | 1 conflito no FL350 (rumos 090 e 000) aos 6 min; 3 distratores já separados (2.000 ft acima, paralelo a 20 NM, sentido oposto em nível par) | 1 par com perda; distratores sem alerta |
| FO-02-1 | APP-SP | 4 chegadas SBSP | portões simétricos (−60° e +60°) ao mesmo tempo: chegam juntos ao IF, no mesmo nível; mais um par 150 s depois | perdas na aproximação |
| FO-03-1 | ACC-CW | 4 voos | subida FL290→FL370 cruzando FL330 nivelado; descida FL380→FL300 cruzando FL340 nivelado | 2 pares com perda |
| FO-04-1 | APP-SP | 6 chegadas SBSP em 150 s | esteira mista (B763 e B77W pesados à frente de médios) | intervalos abaixo do exigido |
| FO-05-1 | APP-SP | 10 chegadas SBSP em 180 s | muito acima do que a final absorve (≈ 1 a cada 2 min a 5 NM) | fila e perdas; espera é a ferramenta |
| FO-06-1 | ACC-CW | 2 partidas, 2 chegadas, 2 sobrevoos | entram no ACC-CW vindos da TMA-SP e do ACC-BS; saem para a TMA-SP e o ACC-BS | limite cruzado sem handoff |

### 2.2 Passos 2 e 3

| Id | Console | Tráfego | Situação criada | Gabarito |
|---|---|---|---|---|
| FO-01-2 | nenhum | 8 sobrevoos no ACC-BS | 2 conflitos (6 e 8 min) e 4 distratores | 2 pares, só eles alertam |
| FO-01-3 | nenhum | 12 sobrevoos no ACC-BS | 3 conflitos em 1 min (6:00, 6:30, 7:00) e 6 distratores | 3 pares, só eles alertam |
| FO-02-2 | APP-SP | 4 vetorados + 2 chegadas | 2 cruzamentos a 90° no mesmo nível (9.000 e 8.000 ft) dentro da TMA-SP | 2 pares |
| FO-02-3 | APP-SP | 6 vetorados + 2 chegadas | 2 frontais (9.000 e 10.000 ft), 1 convergente a 45° (7.000 ft) e as chegadas simétricas ao IF | 4 pares |
| FO-03-2 | ACC-CW | 7 voos | 3 cruzamentos verticais a cada 2 min (subida, descida, subida) | 3 pares |
| FO-03-3 | ACC-CW | 9 voos | 4 cruzamentos verticais em 3 min e uma pilha 2.000 ft acima do primeiro | 4 pares |
| FO-04-2 | APP-SP | 9 chegadas SBSP em 200 s | esteira H/M/L (C208 na mistura) | — |
| FO-04-3 | APP-SP | 12 chegadas SBSP em 242 s | 3 pesados e 2 leves | — |
| FO-05-2 | APP-SP | 12 chegadas SBSP em 220 s | excesso dos dois lados da final: duas pilhas | — |
| FO-05-3 | APP-SP | 8 SBSP + 8 SBGR em 4 min | excesso em dois aeródromos vizinhos | — |
| FO-06-2 | ACC-CW | 3 partidas (2 SBSP, 1 SBRJ), 2 chegadas, 3 sobrevoos | três setores adjacentes: APP-SP, APP-RJ, ACC-BS | — |
| FO-06-3 | ACC-CW | como o passo 2 | mais 3 **pedidos de nível do piloto** (FL390 e FL320), fora do previsto | — |
| FO-06-4 | ACC-CW | como o passo 3 | 5 pedidos: 2 de nível, **desvio por tempo** (20° à direita), **direto a fixo** (chegada pede o fixo seguinte ao próximo) e **descida antecipada** (sobrevoo em FL380). Extensão do projeto: o catálogo prevê só pedido de nível | — |

**Cruzamentos na TMA (FO-02 passos 2 e 3):** abaixo do FL140 os itens `reta` são tráfego vetorado, com
altitude atribuída pelo controle. A regra semicircular não se aplica a eles (decisão de projeto, para criar
cruzamentos e frontais no mesmo nível). O teste de paridade só vale para itens no FL140 ou acima.

**Pedidos do piloto (FO-06 passos 3 e 4):** na hora marcada, o pedido fica **pronto** e aparece na estação do
pseudopiloto dono da aeronave (cartão "FALAR", `docs/pseudopiloto.md` §Pedidos do piloto). O controlador só
"ouve" quando o pseudopiloto fala e confirma: aí o log registra "SIMxxx (piloto, PP-P1): Centro Curitiba,
SIMxxx, solicita nível 390, motivo". Antes disso há só uma nota de sistema, para o instrutor. O pedido conta como
atendido na primeira instrução aceita **compatível** com ele, **depois da fala** (regra de projeto, por tipo):

| Tipo | Frase (modelo; conferir MCA 100-16) | Atende |
|---|---|---|
| nível | "…, solicita nível 390, turbulência" | nível/altitude igual ao pedido |
| desvio | "…, solicita desvio 20 graus à direita, formação meteorológica à frente" | proa do lado pedido, a pelo menos metade dos graus pedidos da proa na hora da fala |
| direto | "…, solicita direto FSP17R, para encurtar a aproximação" | direto ao fixo pedido |
| descida | "…, solicita descida, início de descida antes do previsto" | nível/altitude abaixo da altitude na hora da fala |

Sem fixo no roteiro, o direto pede o fixo nomeado depois do próximo na rota (sem contar a pista); sem fixo
adiante, o pedido não acontece (nota de sistema). O tempo de resposta conta
da fala. O atraso entre o pedido pronto e a fala é evidência do pseudopiloto (dimensionamento), não do aluno.
A aeronave precisa estar na frequência do console do aluno para o pedido aparecer na estação.

Os níveis dos itens `reta` seguem a regra semicircular pelo rumo **magnético** (ICA 100-12; conferir
edição vigente): o conflito do FO-01 é entre dois voos em nível correto, de propósito. O teste confere a
paridade de todos os itens.

### 2.3 FO-17: ocorrências ACAS, revisualização e comunicações

Quatro passos (TA num cruzamento; RA por desvio de nível em rota; RA frontal na TMA com a fonia do piloto; apuração de duas ocorrências na revisualização). Os pilotos cumprem o RA e relatam. Detalhes, fontes e resultados medidos: `docs/ocorrencias_acas.md`.

## 3. Métricas (evidência)

| Métrica | Definição | Exercícios |
|---|---|---|
| Menor separação | menor distância horizontal com menos de 1.000 ft de diferença vertical, amostra de 1 s | todos |
| Pares com perda (STCA) | pares com alerta STCA de perda (3 NM na TMA, 5 NM em rota; `core/alerts.ts`) | todos |
| Instruções (por aeronave) | instruções aceitas do console (o pseudopiloto não conta) | FO-02, FO-03, FO-04 |
| Milhas extras | distância voada − distância planejada na entrada, só de quem saiu | FO-02, FO-04 |
| Espera total | soma dos segundos em espera; aeronaves que esperaram | FO-05 |
| Espaçamento na cabeceira | intervalo entre pousos × GS do seguidor, comparado com a esteira (Doc 4444 8.7.3.4) ou 3 NM | FO-04, FO-05 |
| Antecedência da marcação | 1º alerta STCA do par − hora do `CF` (positivo = antes do sistema) | FO-01 |
| Conflitos não marcados / marcações sem alerta | pares com STCA sem `CF`; `CF` em par que não alertou | FO-01 |
| Limite cruzado sem handoff | aeronave entrou em outro setor sem o handoff aceito | FO-06 (e todos) |
| Pedidos atendidos (resposta média) | pedidos com instrução compatível depois da fala; média do tempo até ela | FO-06 passos 3 e 4 |
| Pedidos atendidos por tipo | atendidos/falados por tipo (nível, desvio, direto, descida) | FO-06 passo 4 |

**Marcação de conflito (FO-01):** na linha de comando, `SIM101 CF SIM102` (ou `CF SIM102` com a aeronave
selecionada). É registro do aluno, não instrução à aeronave; o pseudopiloto não usa.

Limitações das métricas:
- "Ordem de saída da espera" (FO-05) e "níveis intermediários usados" (FO-03) ficam para o instrutor, no log;
  não há cálculo automático.
- O espaçamento na cabeceira é aproximado pelo tempo × GS. O alerta de esteira do motor (distância real na
  final) continua no log e na contagem "Alertas de esteira".
- "Antecedência das ofertas" (FO-06) está no log de handoff; não há cálculo à parte.

## 4. Progressão (próximos passos)

Os passos 1 a 3 de cada FO estão prontos (seção 2). Novos passos entram como novos roteiros na mesma lista,
sem mudar o motor. Fora do alcance atual:
- FO-01: os distratores são fixos; não há tráfego aleatório de fundo misturado ao roteiro.
- FO-05: "transferência entre esperas" é decisão do aluno (instruir `E` em outro fixo); não há medida automática.
- FO-06: a frase do pedido é modelo de projeto (a conferir com o MCA 100-16); a voz é a síntese do navegador.

## 5. Fontes

- Catálogo de exercícios: `training/exercicios_catalogo.json` (Zagreb basic training, EC CCC, FAA JO 3120.4).
- Mínimos radar e vertical: ICA 100-37 (conferir edição vigente).
- Esteira: ICAO Doc 4444, 8.7.3.4 (conferir edição vigente).
- Regra semicircular: ICA 100-12 (conferir edição vigente).
