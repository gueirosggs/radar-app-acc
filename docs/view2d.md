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
| Régua de distância e rumo | Shift + arrastar ou botão direito; rumo **verdadeiro** (°V) |
| Anel laranja na selecionada | clique no alvo; Esc limpa |
| Filtro por console | APP-SP, APP-RJ, ACC-CW, ACC-BS: dono = posição em destaque, demais esmaecidas |
| Temas + razão de contraste | STARS (inspirado), SAGITARIO cinza (inspirado), Personalizado; tabela no painel |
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

Reproduzir: `npm run build && node tests/bench_fps.mjs 150 15`.

## Limitações conhecidas

- Etiquetas não se reposicionam sozinhas nem podem ser arrastadas (sobreposição em tráfego denso).
- Régua e rumos em graus **verdadeiros**; declinação magnética não aplicada.
- Rotas automáticas não evitam conflito: o operador vetora (é o exercício).
- Costa generalizada (28 pontos); TMAs e corredor são formas simples.
