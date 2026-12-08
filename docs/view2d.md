# Tela 2D (F1) — estilo STARS

Fonte dos requisitos: `docs/prompt_principal.md`, seção REQUISITOS — 2D. Fase 1: espaço aéreo e costa
**ilustrativos**, tráfego **fictício**. Não usar para operação.

## Arquitetura (fonte única 2D/3D)

| Camada | Arquivo | Papel | Reuso no 3D (F2) |
|---|---|---|---|
| Cenário e simulação | `core/cenario.ts` | tráfego fictício, guiagem por rota, setor dono, transferências, STCA, esteira, varredura, instruções | sim, sem mudança |
| Conteúdo da etiqueta | `core/etiqueta.ts` | L1/L2/estendida | sim (sprite do 3D) |
| Tela | `view2d/tela.ts` | Canvas 2D: fundo em cache + quadro | não |
| Temas e contraste | `view2d/temas.ts` | temas e razão de contraste WCAG 2.1 | cores podem ser reaproveitadas |
| Painel | `ui/painel.ts` | controles, aeronave selecionada, alertas, linha do tempo | sim |
| Entrada | `main.ts` | laço: tempo real × velocidade → passos de 1 s; desenho por quadro | — |

O motor avança em passos de **1 s** (o mesmo do teste A5). A tela recebe um **plote por varredura**
(padrão 4,5 s; 4 ou 5 s no painel). Entre varreduras a posição exibida não muda, como num radar real.

## Requisitos × implementação

| Requisito (prompt principal) | Implementação |
|---|---|
| L1 indicativo; L2 alt. centenas de ft + GS dezenas de kt ("040 21") | `linhasEtiqueta()`; teste `view2d.test.ts` |
| Estendida: CFL, seta ↑↓, tipo e esteira | 3ª linha "110↓ A320/M"; seta com limiar de 100 ft/min |
| Rastro de 5 plotes | histórico de 6 plotes (5 + atual) por aeronave |
| Linha de projeção | GS × tempo (30 s, 1 min ou 2 min), na proa |
| Varredura configurável 4–5 s | painel; `cfg.periodoVarreduraS` |
| Zoom e pan | roda do mouse (no cursor), arrastar; teclas + e − |
| Anéis de distância | 5/10/20 NM, centro escolhido (SBSP, SBGR, SBKP, SBRJ, SBGL) |
| Régua de distância e rumo | Shift + arrastar; rumo **verdadeiro** (°V). (Até 08/12/2026 também botão direito, que passou a abrir o menu.) |
| Menu de alterações | botão direito no alvo ou na etiqueta: proa, nível, velocidade, direto, espera, retomar, handoff, girar etiqueta (`ui/menu_contexto.ts`). Abre na posição que cobre menos tráfego (etiquetas e alvos ±12 px; 4 quadrantes ao lado do clique e 4 cantos do radar); arrastável pelo cabeçalho, e fica onde foi deixado |
| Girar etiqueta | segundo clique na etiqueta da aeronave já selecionada (1º clique seleciona): 8 posições em volta do alvo, passos de 45° (padrão nordeste) |
| Anel laranja na selecionada | clique no alvo; Esc limpa |
| Filtro por console | APP-SP, APP-RJ, ACC-CW, ACC-BS: dono = posição em destaque, demais esmaecidas |
| Temas + razão de contraste | **Sala iluminada (padrão)**, STARS (inspirado), SAGITARIO cinza (inspirado), Personalizado; tabela no painel |
| Caixas de estado no indicativo | alerta STCA (#C00000, texto branco, "CA", pisca 2 Hz), cautela/esteira (#FFE61F), handoff entrada (branca, pisca 2 Hz) e saída (#B89C47) — handoff pelo console do operador (`docs/handoff.md`) |
| Polígonos marcados como ilustrativos | contorno tracejado + aviso fixo na tela |
| Transferências e alertas na linha do tempo | `LogEventos` (borda de subida); filtros por tipo |

## Regras numéricas e fontes (conferir edição vigente)

| Regra | Valor | Fonte |
|---|---|---|
| Mínimo radar TMA / rota | 3 / 5 NM, 1.000 ft | ICA 100-37 (via `core/alerts.ts`) |
| Esteira na final | H→H 4, H→M 5, H→L 6, M→L 5 NM | ICAO Doc 4444, 8.7.3.4 |
| Horizonte do STCA previsto | 120 s | valor de projeto, **a validar** (pendente) |
| Rampa de aproximação dos perfis | 3° ≈ 318 ft/NM (IF 15 NM ≈ 4.800 ft) | geometria do ILS padrão (ICAO Doc 8168); perfil ilustrativo |
| Níveis semicirculares da ponte e sobrevoos | ímpares/pares por sentido | ICA 100-12 / Anexo 2, tabela de níveis; **simplificado no rumo verdadeiro** |
| Contraste mínimo | 4,5:1 texto (AA); 3:1 texto grande/gráfico | WCAG 2.1, 1.4.3 e 1.4.11 (referência web, não norma de console) |
| Fundo para sala iluminada | #9B9B9B, texto preto (7,6:1); demais #404040 (3,7:1) | EUROCONTROL ITWP 2020, p. 56; EEC Report 292, §4.5.2 e §4.6.2.4 |
| Orientação da tela | norte magnético no alto (imagem girada 22° no sentido horário); opção de norte verdadeiro | decisão do usuário (08/12/2026): alinha a tela às proas e rumos falados, que são magnéticos; declinação 22°W conferida pelas pistas (ver manual técnico §1); **conferir carta/WMM vigente** |
| Piscar de alerta | 2 Hz (250 ms aceso / 250 ms apagado) | FAA HF-STD-010A; ver `docs/estudo_ihm_desempenho_pseudopiloto.md` |

## Tráfego fictício

Mistura: 50% chegadas ILS (SBSP 17R, SBGR 10L, SBKP 15, SBRJ 20L, SBGL 10 — cabeceiras de cenário,
não as da operação), 10% ponte aérea SBSP↔SBRJ (FL150/FL160, trilhas 5 NM à direita do eixo), 40%
sobrevoos FL330–390 a 450 kt. Quem termina a rota reentra (número constante). Semente (seed) fixa →
cenário reprodutível. Prefixos SIM, TRN, EXR, CRX escolhidos para serem fictícios (não conferidos
contra o ICAO Doc 8585).

Com 150 aeronaves a área fica saturada de propósito (teste de carga): aparecem muitos alertas de STCA
e esteira. Para treino, use 30–60.

## Medição (antes × depois)

Valores INDICATIVOS (container de nuvem, Chromium headless, renderização por software, sem GPU).
Critério de aceite: 60 fps com 150 aeronaves. Arquivos: `tests/ref/bench_core_f1_antes.txt` e
`tests/ref/bench_fps_f1_depois.txt`.

| Medida | Antes (só núcleo) | Depois (núcleo + cenário + tela 2D) |
|---|---|---|
| fps, 150 aeronaves | não havia tela | **61** (mín. 61, 15 amostras) |
| Desenho por quadro, 150 | — | mediana 0,6 ms, p95 0,9 ms |
| Passo de 1 s do motor, 150 | tick 2,14 ms (p95 3,68) | 2,6 ms (p95 3,4), com guiagem e log |
| Pior quadro (passo + desenho), 150 | — | ≈ 4,3 ms de 16,7 ms |
| 300 aeronaves | tick 8,2 ms | 61 fps; pior quadro ≈ 13 ms (perto do limite) |

### Tema Sala iluminada + caixas de estado (08/12/2026)

Arquivo: `tests/ref/bench_fps_tema_iluminada.txt`. O desenho por quadro cresceu (caixas e `measureText`),
mas segue longe do orçamento com 150 aeronaves.

| Medida | Antes (tema STARS, F1) | Depois (Sala iluminada) |
|---|---|---|
| fps, 150 | 61 | 61 |
| Desenho p95, 150 | 0,9 ms | 2,0 ms |
| Passo do motor p95, 150 | 3,4 ms | 4,0 ms (variação do container; motor não mudou) |
| Pior quadro, 300 | ≈ 13 ms | ≈ 17,9 ms — **passa do orçamento de 16,7 ms**; fps mínimo 60 |

Com 300 aeronaves o limite é o motor (passo de 1 s ≈ 12–15 ms num só quadro). Mitigação prevista se
300 virar requisito: distribuir o passo do motor em fatias ao longo dos quadros.

Reproduzir: `npm run build && node tests/bench_fps.mjs 150 15`.

## Limitações conhecidas

- Etiquetas não se reposicionam sozinhas nem podem ser arrastadas (sobreposição em tráfego denso).
- Régua e rumos em graus **verdadeiros**; declinação magnética não aplicada.
- Rotas automáticas não evitam conflito: o operador vetora (é o exercício).
- Costa generalizada (28 pontos); TMAs e corredor são formas simples.

## Subtela de comandos (08/12/2026)

- **Enter executa.** No bloco da aeronave selecionada, mude Proa, Nível ou Vel. e tecle Enter: executa a
  instrução daquele campo. Antes o Enter não fazia nada, só o botão. O resultado aparece logo abaixo, em verde
  (aceito) ou vermelho (recusado).
- **Dica ao passar o mouse** em cada campo, botão e comando da linha (P, N, A, V, M, D, E, R, S, X, ILS, F, CF).
- **Cor por criticidade** (mesmas cores dos alertas):
  - vermelho: handoff recebido (botão Aceitar em destaque), limite com o próximo setor a 60 s ou menos sem
    oferta, e aeronave selecionada em perda de separação (STCA);
  - âmbar: transferência de comunicação pendente, oferta feita e STCA previsto.

## Norte magnético no alto (08/12/2026)

Pedido: "girar a tela 22W pra alinhar com o norte da tela". A imagem inteira (costa, volumes, pistas, alvos,
projeções) gira pela declinação (`cfg.declinacaoW`, 22°W): o norte magnético fica no alto e uma proa magnética
360 aponta para cima. Os textos (etiquetas, rótulos) continuam na horizontal, porque a rotação é feita na
projeção (`Tela2D.sx/sy/mx/my`), não no canvas.

- Painel → **Norte**: "magnético no alto (gira 22°)" (padrão ligado). `?norte=V` na URL abre com norte verdadeiro.
- Indicador no canto superior direito: seta **M** (magnético) e **V** (verdadeiro).
- Régua (Shift+arrastar): mostra rumo verdadeiro e magnético (`°V` e `°M`).
- Zoom pela roda mantém parado o ponto sob o cursor; arrastar move a imagem na direção do mouse, com ou sem rotação.
- O motor não muda: continua em graus verdadeiros; só a tela gira.

### Corredor SP-RJ em 090/270°M (08/12/2026)

Com o norte magnético no alto, o corredor ilustrativo e a trilha da ponte aérea ficam paralelos à base do
monitor: o eixo foi refeito em 090/270°M (antes era um retângulo leste-oeste verdadeiro, que só ficava
horizontal com norte verdadeiro). Medido: eixo projetado 089,99°M; tempo da ponte dentro do corredor 47,3% →
50,4% e fora dele (ACC-CW) 2,6% → 0%. O eixo real SBSP–SBRJ é 078°V/100°M: o 090°M é suposição de desenho,
**a conferir** com a AIP ENR 3 / carta ENRC vigente.

### Rótulos dos setores de ACC (08/12/2026)

Cada setor de ACC mostra nome, faixa de níveis e frequência fictícia (ex.: "ACC-CW 3 (leste baixo) / FL000–245 ·
126,325"). Como os setores são maiores que a tela, o rótulo vai no centro da parte **visível** do setor
(recorte do polígono pela tela, `centroVisivel`) e acompanha zoom e arrasto. Setores empilhados (baixo/alto,
mesmo contorno) ficam um abaixo do outro. Cor do órgão, a mesma do contorno.
