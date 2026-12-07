# A5 — Rosa dos ventos: especificação, motor e teste de aceite

## Fonte
Módulo de avaliação ATCO, seções 3 (A5) e 6 (aceite). Idealização e validação: Gilmar Gueiros da Silva.

## Premissas da referência (`tests/ref/rosa_ref.py`, arquivo oficial, copiado sem alteração)
SHA-256: `9fe3b6217dcda9a97ff72ea1737fd537f42dbdf3a26325ee29b1633030fe3837`

| Premissa | Valor | Onde no código (`training/a5_rosa.ts`) |
|---|---|---|
| Velocidade | 250 kt, todas iguais | `CONFIG_A5_PADRAO.velocidadeKt` |
| Nível | o mesmo para todas (FL150) | `nivelFL` |
| Razão de curva | 3°/s | `razaoCurvaGrausS` |
| Passo de integração | 1 s | `passoS` |
| 1ª proa | curso inicial + X° | `procedimentoReferencia` (instrução `curva`, gatilho `inicio`) |
| 2ª proa | quando a distância voada = R, direto ao centro do gate (rumo calculado uma vez) | gatilho `distancia_voada`, instrução `direto_gate` |
| Gate | ±5 NM, centrado no prolongamento da radial de entrada, lado oposto, à distância R | `meiaLarguraGateNm`; cruzamento por projeção no curso original |
| Separação mínima | menor distância horizontal entre qualquer par em todo o exercício | `separacaoMinimaNm` |
| Fim | todas cruzaram a linha do gate ou t ≥ 3R/V | laço de `simularA5` |

Ordem de cada passo (igual à referência): curva → avanço → gatilhos → gate; depois, separação entre pares.

## Avaliação (seção 3)
- `sucesso` = todas no gate **e** sem perda de separação (mínimo 5 NM ou 3 NM, ICA 100-37, conferir edição vigente).
- Coluna "Gate" da tabela ≠ sucesso: 8 anv/30 NM/+10° passa 8/8 no gate com 3,9 NM → perda de separação (teste dedicado).
- Instruções: ideal 2/aeronave; aceitável 3; acima de 3, abaixo do padrão.
- Resultado é evidência; nunca critério automático de reprovação (seção 0).

## Como medir
```
npm run ref                         # referência oficial → compare com tests/ref/rosa_ref_saida.txt
python3 tests/ref/exportar_ref.py   # valores não arredondados → tests/ref/rosa_ref_valores.json
npm test                            # aceite: 16 cenários ±0,3 NM, gate exato + regras
npm run relatorio:a5                # relatório lado a lado → tests/ref/relatorio_a5.md
```
