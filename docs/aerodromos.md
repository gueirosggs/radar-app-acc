# Aeródromos — `data/airports.json`

Gerado por `python3 tools/build_airports.py` a partir da AISWEB/DECEA (ROTAER + distâncias declaradas),
consulta em 07/12/2026, página atualizada em 03/12/2026. Emenda ROTAER de cada aeródromo no campo `rotaer`.
SBSP e SBKP já têm a D-AMDT 50/26 publicada: refazer a extração quando entrar em vigor. Conferir edição vigente.

## O que é bruto e o que é derivado
- **Bruto (transcrito):** ARP, elevação, TORA/TODA/ASDA/LDA, coordenadas da tabela, deslocamentos de cabeceira.
- **Derivado (WGS-84, Vincenty):** rumo verdadeiro, distância entre os pontos, afastamento entre eixos de paralelas.
- **Verificação:** o campo `coord_representa` diz o que a coordenada publicada é. Ela varia por aeródromo:
  10 cabeceiras deslocadas em uso (SBBR, SBGR 10L/28R, SBMT, SBGL 15/33) e 18 extremidades físicas.
  Para o ILS, o ponto de toque deve partir da cabeceira em uso: nas extremidades físicas com deslocamento
  (SBSP 17R/35L), o motor desloca o ponto ao longo do eixo.

## Resultados que mudam regras do simulador
| Aeródromo | Paralelas | Afastamento | Esteira (Doc 4444, < 760 m) |
|---|---|---|---|
| SBBR | 11L/29R e 11R/29L | 1.800 m | pistas distintas |
| SBGR | 10L/28R e 10R/28L | 372 m | **pista única** |
| SBSP | 17L/35R e 17R/35L | 214 m | **pista única** |
| SBRJ | 02L/20R e 02R/20L | 83 m | **pista única** |

As pistas de SBGR já são publicadas como 10/28. A numeração 09/27 ficou desatualizada.

## SBBR — referência do curso ATM 015 (TMA-BR)
Duas paralelas com eixos a 1.800 m (THR 29L e 29R deslocadas 150 m para RESA). O treino usa a configuração
de **uma pista**, preparado para **duas**: `airports.json` traz as duas; a escolha das pistas em uso fica na
configuração do exercício.

## Escopo (07/12/2026)
Posições: APP-SP, APP-RJ, ACC-CW, ACC-BS e as TWRs da área (simuladores de torre existentes). SBBR fica no
arquivo só como referência do ATM 015; não entra nos cenários. Exercício integrado APP + ACC + TWR: IN-01 (futuro).
