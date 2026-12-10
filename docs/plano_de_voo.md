# Plano de voo, comandos por texto e strips (passo 4)

Código: `core/cenario.ts` (instruções e plano de voo), `core/comandos.ts` (gramática), `core/desempenho.ts`
(velocidade instruída e espera), `ui/painel.ts` (linha de comando e strips). Testes: `tests/plano_voo.test.ts`.

Fase 1: fixos, rotas e códigos SSR **fictícios**. Nada aqui é procedimento publicado. Nenhum resultado do
simulador é critério automático de reprovação; o log é evidência para o instrutor.

## 1. Fixos nomeados (sintéticos)

Os nomes têm dígito e não têm 5 letras. Assim não coincidem com designadores reais (5 letras) nem com
auxílios (2 ou 3 letras). Posições derivadas das cabeceiras de `data/airports.json`.

| Nome | Onde | Exemplo |
|---|---|---|
| `G<aa><n>` | portão de chegada a 45 NM da cabeceira em uso, a −60°, −30°, 0°, +30°, +60° do prolongamento do eixo | `GSP3` |
| `S<aa><n>` | portão de saída a 45 NM da cabeceira em uso, a −90°, −45°, 0°, +45°, +90° do rumo de decolagem | `SSP3` |
| `D<aa><pista>` | fixo de saída a 8 NM no rumo de decolagem, para cada cabeceira | `DSP35L` |
| `I<aa><pista>` | IF a 15 NM no prolongamento, para cada cabeceira | `ISP17R` |
| `F<aa><pista>` | fixo a 8 NM | `FSP17R` |
| `RW<pista>` | cabeceira (só na rota da aeronave) | `RW17R` |
| `PTE1E` `PTE1` `PTE1S` / `PTE2E` `PTE2` `PTE2S` | ponte aérea na trilha do corredor (090°M SP→RJ / 270°M RJ→SP, 5 NM à direita do eixo): entrada a 25 NM antes do centro, meio, saída a 25 NM depois (11.000 ft) | `PTE1S` |
| `GRW1–4` `GRA1–6` `GRN1–2` `GRB1–6` `GRM1` `GR10A–B` `GR28A–C` | Point Merge de SBGR: entradas, arcos, merge point e trecho até o IAF, nas posições do PMS publicado (derivadas das cartas; correspondência no manual técnico, 17.2) | `GRM1` |

`aa` são as duas últimas letras do ICAO (SBSP → `SP`). As chegadas agora entram por um dos 5 portões, em
vez de um azimute contínuo. Isso concentra o tráfego em 5 pontos por aeródromo, o que é mais próximo de uma
STAR e permite o "direto" por nome. STAR e SID reais ficam para a Fase 2 (decisão do idealizador, 08/12/2026).

### 1.1 SID ilustrativa (partidas)

Rota gerada por `novaPartida` (`core/cenario.ts`). **Não é procedimento publicado.**

| Ponto | Distância da cabeceira | Nível/altitude | Velocidade |
|---|---|---|---|
| início (já no ar) | 2 NM no rumo de decolagem | elevação + 1.500 ft | 180 kt |
| `D<aa><pista>` | 8 NM | elevação + 5.000 ft | programa (≤ 250 kt abaixo do FL100) |
| `S<aa><n>` | 45 NM, um dos 5 portões | FL170 se o rumo magnético do portão for < 180°, senão FL180 | programa |
| fim | 120 NM no rumo do portão | cruzeiro: FL330/350/370 (rumo < 180°) ou FL340/360/380 | programa |

- Níveis por regra semicircular sobre o rumo **magnético** (ICA 100-12; conferir edição vigente).
- A aeronave já começa sob controle do APP: a transferência TWR→APP na decolagem não é modelada.
- Os portões S têm mais abertura (±90°) que os de chegada (±60°) para que as saídas cruzem as chegadas
  (exercício FO-14).

## 2. Plano de voo da aeronave

| Campo | Onde | Observação |
|---|---|---|
| SSR | `pv.ssr` | sequência octal 4101–4777 (faixa escolhida para o simulador, não a alocação real) |
| CFL | `a.cfl` | nível do fixo, ou o nível instruído |
| XFL | `pv.xfl`, `pv.xflCom` | coordenado com o próximo órgão previsto; vai para a linha do tempo como **Coordenação** |
| Rota | `rota[i..]` | nomes dos fixos à frente |

## 3. Instruções

`Simulacao.instruir(id, tipo, valor, sentido, por)` devolve `{ok, texto}` e registra **sempre** na linha do
tempo, com autor (`por`) e dados. Recusas não mudam o estado.

| Tipo | Efeito | Limites |
|---|---|---|
| `proa` | vetoração: sai da rota e da espera | lado D/E opcional |
| `nivel` | **não tira da rota** (mudança em relação ao passo 3); substitui o nível dos fixos | teto do tipo |
| `velocidade` | IAS/CAS **alvo** (antes era teto: velocidade maior era ignorada — corrigido) | VMO; piso = velocidade de aproximação do perfil |
| `mach` | Mach alvo | MMO |
| `direto` | fixo da rota → pula para ele; outro fixo nomeado → entra antes do próximo, no nível atual | fixo precisa existir |
| `espera` | espera à direita no fixo | ver seção 4 |
| `rota` | volta ao plano automático: rota, níveis dos fixos e programa de velocidade | — |
| `ssr` | troca o código | 4 dígitos 0–7; recusa 7500/7600/7700; avisa código duplicado |
| `xfl` | registra o XFL coordenado | — |
| `pista` | chegada: nova cabeceira, direto ao IF dela e aproximação | cabeceira precisa existir no aeródromo |
| `frequencia` | só registro (o lado piloto) | — |

**Velocidade abaixo do FL100.** O limite de 250 kt (ICA 100-12 / Anexo 11 App. 4) continua no programa
automático. A velocidade **instruída** não é limitada a 250 kt: é decisão do controle. Conferir na ICA 100-12
vigente em que casos o ATC pode autorizar mais de 250 kt abaixo do FL100. Quem avalia é o instrutor.

## 4. Espera

Fonte dos limites: ICAO Doc 8168 (PANS-OPS) Vol. I, 6ª ed. (2018), Amdt 11 (28/11/2024), seção de espera —
conferir edição vigente e as esperas publicadas na AIP Brasil. A tabela abaixo foi conferida só em fonte
secundária (SKYbrary); uma fonte cita 280 kt acima do FL340 (provável valor para turbulência) — não confirmado.

| Faixa | Velocidade máx. | Perna de afastamento |
|---|---|---|
| até 14.000 ft | 230 kt | 1 min |
| até FL200 | 240 kt | 1,5 min |
| até FL340 | 265 kt | 1,5 min |
| acima | M0,83 | 1,5 min |

Simplificações (registradas para não passar como fiéis):
- entrada **sempre direta**, sem setores de entrada paralela ou deslocada;
- rumo de aproximação = rumo da aeronave ao fixo no momento da instrução (não há espera publicada);
- perna contada do fim da curva de afastamento, não do través do fixo;
- curva limitada a 25° de inclinação (`core/atmosfera.ts`): a 230 kt dá ≈ 2°/s, então a volta leva
  ≈ 5 min em vez dos ≈ 4 min da curva de razão padrão (3°/s). Medido no teste.

Sai da espera com `proa`, `direto`, `rota` ou `pista`.

## 5. Comandos por texto

Gramática em `core/comandos.ts` (cabeçalho do arquivo). A mesma função serve à linha de comando do
controlador (agora) e à estação do pseudopiloto (próximo passo).

```
SIM110 P270D N150 V250      proa 270 pela direita, FL150, 250 kt
D GSP3                       direto GSP3 (aeronave selecionada)
SIM110 E ISP17R              espera no IF da 17R
SIM110 M78 · S4512 · X160    Mach 0,78 · código 4512 · XFL 160
SIM110 ILS 35L · R · F 119.05
```

A linha é interpretada inteira antes de executar: se um comando for inválido, **nada** é executado. Sem
indicativo, vale a aeronave selecionada. Autor no log: a posição do operador ou `instrutor`.

## 6. Strips do console

Com a posição escolhida, o painel lista as aeronaves com controle ou comunicação na posição, oferecidas a
ela, ou previstas para entrar dentro da antecedência do handoff (`CONFIG_HANDOFF_PADRAO.antecedenciaS`).
Ordem: handoff recebido, TOC pendente, oferecido, assumido, previstas. Campos: indicativo, tipo/esteira,
SSR, destino e pista, CFL, XFL, próximo fixo, próximo órgão e tempo (passos de 5 s), estado. Cor da borda
segue as caixas da tela (branca = handoff recebido; ocre = saída; verde = assumido). Clique seleciona.

## 7. Medição (`tests/ref/bench_plano_voo_depois.txt`, indicativo)

| | antes | depois |
|---|---|---|
| núcleo, 150 anv (tick p95) | 3,5 ms | 2,5 ms |
| página, 150 anv: passo do motor p95 / fps | 5,8 ms / 61 | 4,7 ms / 61 |
| página, 300 anv: passo do motor p95 / pior quadro | 17,7 / 20,9 ms | 17,5 / 20,9 ms |

Sem custo mensurável. A diferença em 150 está dentro do ruído entre execuções. Os 300 continuam acima do
orçamento de 16,7 ms no pior quadro (já era assim no passo 3); a mitigação continua pendente (repartir a
previsão de setor e o passo do motor entre quadros).

## 8. Limitações

- SID ilustrativa só (seção 1.1); sem SID/STAR reais da AIP até a Fase 2.
- Sem transferência TWR→APP na decolagem.
- "Retomar" volta ao próximo fixo da rota, mesmo que tenha ficado para trás durante a vetoração.
- XFL não muda o perfil da aeronave; é registro de coordenação.
- Frequência é só registro; a transferência de comunicação continua sendo a ação TOC do controlador.

## Declinação magnética (08/12/2026)
- Decisão do idealizador: **22° W** em toda a área (`DECLINACAO_W_PADRAO`, `core/geo.ts`; `declinacaoW` no cenário).
- O motor voa em graus verdadeiros (como a referência `tests/ref/rosa_ref.py`). São **magnéticos**: a proa
  instruída (`P270` = 270 magnética = 248 verdadeira), a proa mostrada no painel e na estação do pseudopiloto,
  o rumo de aproximação da espera e a regra semicircular (ICA 100-12 / Anexo 2 — conferir edição vigente).
- Conferência: pela diferença entre designador e rumo verdadeiro das pistas em `data/airports.json`, SBSP 17R/35L
  dá 23,1° W, SBKP 15/33 22,5° W e SBRJ 02L/20R 22,6° W (designadores são arredondados de 10°). O valor real
  varia na área e no tempo: conferir a carta/AIP e o modelo geomagnético vigente (WMM).
- O vento continua em graus verdadeiros (como no METAR); a ATIS informa vento magnético — conversão a fazer
  quando houver ATIS no simulador.
