# Núcleo (`core/`) — motor único do radar e dos exercícios

| Arquivo | Papel | Regras e fontes |
|---|---|---|
| `geo.ts` | ângulos, rumo, distância no plano | convenção x = leste, y = norte, NM, graus verdadeiros |
| `projection.ts` | lat/lon → NM (azimutal equidistante, esfera) | erro < 0,5% contra Vincenty/WGS-84 entre aeródromos da área (teste) |
| `sim.ts` | cinemática: curva limitada (3°/s), GS, razão vertical; instruções proa/curva/direto/nível/velocidade | mesma ordem de operações da referência `rosa_ref.py`; o A5 usa este arquivo |
| `alerts.ts` | STCA (perda atual + previsto) e esteira | mínimos ICA 100-37; esteira Doc 4444 8.7.3.4 (J como proposta, a validar); horizonte do STCA 120 s = valor de projeto |
| `events.ts` | linha do tempo com horário; alerta registrado só na borda de subida | — |
| `airspace.ts` | polígono + faixa de altitude → setor dono; prioridade TMA > ACC; corredor delegável por fase | `data/airspace/*.geojson` ILUSTRATIVOS (Fase 1); `data/delegacao.json` |

## Medição de desempenho (indicativa, container de nuvem, sem GPU)
`npx vite-node tests/bench_core.ts 150` — tick = passo de todas + STCA de todos os pares + setor dono.

| Aeronaves | Mediana | p95 | Máx |
|---|---|---|---|
| 150 | 2,1 ms | 3,7 ms | 4,0 ms |
| 300 | 8,2 ms | 8,6 ms | 10,1 ms |

O núcleo roda 1 vez por segundo de simulação (o radar atualiza a cada 4–5 s); os 60 fps são da tela, que
interpola entre ticks. Com 150 aeronaves o núcleo usa ~2 ms por segundo simulado. Saída bruta em
`tests/ref/bench_core_f1_antes.txt`.

## Premissas a validar
- STCA: horizonte 120 s e passo 5 s (projeto); mínimo por setor: 3 NM abaixo de FL195, 5 NM acima (no bench).
- Corredor da ponte aérea na fase com dois APPs: fica com o APP mais próximo.
- Esteira categoria J (A380): fora do prompt principal; marcado para validação.
