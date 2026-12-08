# Catálogo de tipos de exercício ATCO

Dados em `training/exercicios_catalogo.json`; tipos e validação em `training/catalogo.ts`; teste em `tests/catalogo.test.ts`.
Pesquisa feita em 07/12/2026, com Firecrawl; ampliada em 08/12/2026 com os cursos ICEA ATM002/ATM015 e literatura NASA (ver `docs/atm002_atm015.md`).

## Finalidades
| Finalidade | Uso | Prefixo | Qtd. |
|---|---|---|---|
| Perfil | testar aptidão antes ou no início da formação; apoia a indicação TWR/APP/ACC (seção 4 do módulo) | PF | 9 |
| Formar | basic e rating training, com complexidade crescente | FO | 16 próprios |
| Reciclar | controlador habilitado: refresher/recurrent, emergências, sistemas degradados, atualização de normas | RC | 10 próprios |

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

| ICEA ATM002 (2021) e ATM015 (PUD 2021, Sistemática 2022) | primária interna (acervo do idealizador) | FO-10 a FO-16, RC-08 a RC-10, IN-02: unidades do ATM002 e situações da prática integrada do ATM015 |
| NASA NTRS 20140008607 e 20190000364 | primária (por resumo) | RC-07: transição de carga como evento; nº de aeronaves como principal variável de carga |
| ICAO Doc 9868 PANS-TRG, 3ª ed. 2020 | primária (edição conferida; texto não lido) | 10 unidades de competência usadas no campo `competencias` |

## Exercícios novos (08/12/2026)
| Id | Nome | Órgão | Depende de |
|---|---|---|---|
| FO-10 | Valores estimados (rumo, distância, velocidade, ETO) | todos | — |
| FO-11 | Identificação, perda e reidentificação | todos | código duplicado / falha de transponder no cenário |
| FO-12 | Vetoração em corredor com gates | APP | — |
| FO-13 | Conflitos por geometria | ACC | gerador de conflito por geometria |
| FO-14 | Sequenciamento com saídas cruzando as chegadas | APP | — (partidas feitas 08/12/2026) |
| FO-15 | Reorientação e limite de autorização | ACC | — |
| FO-16 | Passagem de serviço em posição | todos | — |
| RC-07 | Transição de carga pico ↔ vale | todos | demanda programada no tempo |
| RC-08 | Aeródromo impraticável, desvio para alternativa | APP | — |
| RC-09 | Vetoração sem giro | APP | comando "inicie/pare curva" no pseudopiloto |
| RC-10 | Despressurização e descida de emergência | ACC | evento de descida de emergência |
| IN-02 | Prática integrada ACC/APP com METAR/ATIS e eventos | todos | eventos programados; formativa |

Todos `planejado`. As métricas são evidência para o instrutor, não critério automático de reprovação.

## Limites
- Exercícios originais: medem as mesmas aptidões, sem copiar itens de testes protegidos.
- FEAST III (personalidade) ficou fora: é avaliação psicológica (o módulo diz que a indicação "não a substitui").
- O limiar de 75% e as faixas de nota de Zagreb são de uma instituição; não viram regra aqui.

## Torre (TWR)
O CRCEA-SE já tem simuladores de torre para cada aeródromo da área. FO-08 (uso da pista) e C-TWR1 ficam
`externo`: rodam lá; este projeto importa o resultado para o perfil e o painel e faz a transferência radar ↔ TWR (F5).
