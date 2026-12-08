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

## 2. Os roteiros (passo 1 da progressão)

| Id | Console | Tráfego | Situação criada | Sem ação do aluno (teste) |
|---|---|---|---|---|
| FO-01-1 | nenhum (observação) | 5 sobrevoos no ACC-BS | 1 conflito no FL350 (rumos 090 e 000) aos 6 min; 3 distratores já separados (2.000 ft acima, paralelo a 20 NM, sentido oposto em nível par) | 1 par com perda; distratores sem alerta |
| FO-02-1 | APP-SP | 4 chegadas SBSP | portões simétricos (−60° e +60°) ao mesmo tempo: chegam juntos ao IF, no mesmo nível; mais um par 150 s depois | perdas na aproximação |
| FO-03-1 | ACC-CW | 4 voos | subida FL290→FL370 cruzando FL330 nivelado; descida FL380→FL300 cruzando FL340 nivelado | 2 pares com perda |
| FO-04-1 | APP-SP | 6 chegadas SBSP em 150 s | esteira mista (B763 e B77W pesados à frente de médios) | intervalos abaixo do exigido |
| FO-05-1 | APP-SP | 10 chegadas SBSP em 180 s | muito acima do que a final absorve (≈ 1 a cada 2 min a 5 NM) | fila e perdas; espera é a ferramenta |
| FO-06-1 | ACC-CW | 2 partidas, 2 chegadas, 2 sobrevoos | entram no ACC-CW vindos da TMA-SP e do ACC-BS; saem para a TMA-SP e o ACC-BS | limite cruzado sem handoff |

Os níveis dos itens `reta` seguem a regra semicircular pelo rumo **magnético** (ICA 100-12; conferir
edição vigente): o conflito do FO-01 é entre dois voos em nível correto, de propósito. O teste confere a
paridade de todos os itens.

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

**Marcação de conflito (FO-01):** na linha de comando, `SIM101 CF SIM102` (ou `CF SIM102` com a aeronave
selecionada). É registro do aluno, não instrução à aeronave; o pseudopiloto não usa.

Limitações das métricas:
- "Ordem de saída da espera" (FO-05) e "níveis intermediários usados" (FO-03) ficam para o instrutor, no log;
  não há cálculo automático.
- O espaçamento na cabeceira é aproximado pelo tempo × GS. O alerta de esteira do motor (distância real na
  final) continua no log e na contagem "Alertas de esteira".
- "Antecedência das ofertas" (FO-06) está no log de handoff; não há cálculo à parte.

## 4. Progressão (próximos passos)

O catálogo prevê progressão em cada FO (ex.: FO-01 "1 conflito → vários simultâneos", FO-04 "3 → 12
chegadas"). Só o **passo 1** de cada um está pronto. Os seguintes entram como novos roteiros na mesma lista
(`passo: 2, 3…`), sem mudar o motor.

## 5. Fontes

- Catálogo de exercícios: `training/exercicios_catalogo.json` (Zagreb basic training, EC CCC, FAA JO 3120.4).
- Mínimos radar e vertical: ICA 100-37 (conferir edição vigente).
- Esteira: ICAO Doc 4444, 8.7.3.4 (conferir edição vigente).
- Regra semicircular: ICA 100-12 (conferir edição vigente).
