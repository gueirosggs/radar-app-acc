# Catálogo de tipos de exercício ATCO

Dados em `training/exercicios_catalogo.json`; tipos e validação em `training/catalogo.ts`; teste em `tests/catalogo.test.ts`.
Pesquisa feita em 07/12/2026, com Firecrawl.

## Finalidades
| Finalidade | Uso | Prefixo | Qtd. |
|---|---|---|---|
| Perfil | testar aptidão antes ou no início da formação; apoia a indicação TWR/APP/ACC (seção 4 do módulo) | PF | 9 |
| Formar | basic e rating training, com complexidade crescente | FO | 9 próprios (14 contando os de uso múltiplo) |
| Reciclar | controlador habilitado: refresher/recurrent, emergências, sistemas degradados, atualização de normas | RC | 6 próprios (11 contando os de uso múltiplo) |

Um exercício pode servir a mais de uma finalidade (ex.: FO-07 convencional também prepara para a falha de radar na reciclagem).

## Fontes e o que cada uma sustenta
| Fonte | Tipo | Sustenta |
|---|---|---|
| FAA JO 3120.4S | primária (lida em trechos) | progressão por complexidade (TSEW nível 10+), controle não radar (Stage 6), posições Radar + Radar Associate, Proficiency Training (Recurrent, Refresher, Supplemental, Skill Enhancement) |
| AT-SAT (site de preparação) | secundária | subtestes Dials, Applied Math, Angles, Scan, Letter Factory, Air Traffic Scenarios → PF-01, 02, 03, 05, 07, 08 |
| EUROCONTROL FEAST (página oficial + Wikipedia) | primária + secundária | FEAST I (cognitivo + inglês), FEAST II (DART, Multipass), FEAST III (personalidade) → PF-04 a PF-09 |
| Univ. de Zagreb / HUSK (basic training EUROCONTROL) | secundária (artigo) | 21 exercícios de ~45 min (7 TWR, 7 APP, 7 ACC); variação de tráfego, conflitos e fluxos; ciclo briefing → execução → debriefing |
| Reg. (UE) 2015/340 | primária (trecho) | continuation training = refresher + conversion; situações anormais e de emergência |
| EUROCONTROL CCC Ed. 2.0 | primária (não lida) | ementa de basic e rating training; precisa ser lida para mapear objetivos |

## Limites
- Exercícios originais: medem as mesmas aptidões, sem copiar itens de testes protegidos.
- FEAST III (personalidade) ficou fora: é avaliação psicológica (o módulo diz que a indicação "não a substitui").
- O limiar de 75% e as faixas de nota de Zagreb são de uma instituição; não viram regra aqui.

## Torre (TWR)
O CRCEA-SE já tem simuladores de torre para cada aeródromo da área. FO-08 (uso da pista) e C-TWR1 ficam
`externo`: rodam lá; este projeto importa o resultado para o perfil e o painel e faz a transferência radar ↔ TWR (F5).
