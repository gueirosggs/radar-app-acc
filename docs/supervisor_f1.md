# Posição supervisor — F1: setores, carga e LRO (análise, requisitos e roteiro de validação)

Situação: **protótipo para validação** (10/12/2026). Código: `core/supervisor.ts` (regras, sem desenho),
`ui/supervisor_ui.ts` (tela), `data/capacidade_setor.json` (tabelas), `tests/supervisor.test.ts` (16 testes),
medição em `tests/ref/bench_supervisor.txt`. Visão geral das fases em `docs/gerencia_supervisor.md`.

Pedido do idealizador (10/12/2026): "um painel do supervisor para abrir e fechar setores, ver a carga de cada setor
e registrar o LRO eletrônico só com códigos — indicar quando houver necessidade de abrir o setor, criar níveis de
alerta: verde, amarelo e vermelho (acima do NRef)". E: "analise um sistema e o que ele precisa ter, podemos validar e
testar juntos".

Princípio do projeto mantido: **tudo é evidência para o supervisor decidir**. Nada abre ou fecha sozinho; nada é
critério de aprovação ou reprovação.

## 1. Onde fica e como abrir
No painel do controlador (`index.html`), escolha **Órgão** e **Função = Supervisor** (ou Chefe de Equipe). Para os
4 órgãos de uma vez, Órgão = Todos e Função = Instrutor. A seção "Supervisor: setores, carga e LRO" aparece logo
abaixo do "Quadro do órgão".

## 2. O que o sistema precisa ter (análise)
A decisão central do supervisor é **configurar os setores pela carga**: abrir quando a carga passa da capacidade e
agrupar quando ela cai, antes de pedir medida ATFM. Para isso ele precisa de 4 coisas, nesta ordem:

1. **Saber a capacidade** de cada setor e de cada agrupamento (NRef e NPico).
2. **Ver a carga** de cada console, agora e prevista, comparada com a capacidade, com um alerta que se lê de longe.
3. **Agir na configuração** (abrir e fechar) com a ação registrada, hora e responsável.
4. **Registrar** no LRO o que aconteceu no turno, sem texto livre e sem nomes.

### 2.1 Requisitos funcionais
| Id | Requisito | Como está na F1 | Fonte |
|---|---|---|---|
| RF1 | Configuração de setores: cada setor em exatamente um console; abrir (desagrupar) e fechar (agrupar) só entre setores do mesmo órgão | `ConfiguracaoSetores`: começa na configuração mínima (um console por órgão); "Abrir" e "Agrupar com … Fechar" | ICA 100-22 (2023), 5.2.1.5 a 5.2.1.8: gestão dinâmica da capacidade pela configuração (agrupar e desagrupar setores) antes de medida ATFM |
| RF2 | Capacidade por setor e por agrupamento | NRef/NPico pelo tempo médio de permanência T nas Tab. 17 (ACC), 18 (APP) e 19 (APP finais); agrupamento sem valor declarado = o menor NRef e o menor NPico dos setores dele | MCA 100-26 (2025), cap. 1 (XXVIII NRef, XXIX NPico) e Anexo IV (tabelas e NOTA ao 3.3.1) |
| RF3 | Carga agora e prevista | Agora: aeronaves em controle de cada setor (pelo handoff). Prevista: próximos 20 min, minuto a minuto, pela posição prevista de cada aeronave | projeto (dados do simulador) |
| RF4 | Níveis de alerta | ● verde: até NRef−2, sem previsão acima do NRef · ▲ amarelo: NRef−1 ou NRef, ou previsão acima do NRef em até 20 min · ■ vermelho: acima do NRef | definição do idealizador (vermelho acima do NRef); margem e horizonte: projeto |
| RF5 | Marca de saturação | SAT: acima do NPico, ou acima do NRef depois de mais de 19 min acima dele na hora | MCA 100-26: NPico por no máximo 19 min em 1 h; NRef por mais de 19 min ou NPico superado → medidas ATFM; saturação (XXXV) |
| RF6 | Indicar a necessidade de abrir | Console agrupado acima do NRef, ou com previsão acima dele → "Abrir X", com X o setor de maior carga (agora + máxima prevista). Setor já sozinho acima do NRef → orientação (até 19 min/h até o NPico; depois ATFM) | MCA 100-26 e ICA 100-22 (acima); escolha do setor: projeto |
| RF7 | LRO eletrônico só com códigos, **um por órgão** | Código da lista, local (o órgão inteiro ou um setor dele), operador pelo **código da escala** (2 a 6 letras e algarismos, com algarismo: um nome não passa), hora da simulação. Registro manual e automático (VRM, SAT, NRM, ABS, AGS). Cada registro leva o órgão; supervisor e chefe veem e exportam o do seu órgão, o instrutor os 4. Exporta CSV | ICA 63-33 (2023), 1.3.43: LRO, livro dos órgãos ATC para todas as ocorrências do turno; ICA 81-4 (2026), cap. 1, XXVII: ocorrência de tráfego aéreo registrada em LRO; sem nomes: regra F4 do projeto |
| RF8 | Rastro das ações | Abrir e fechar também vão ao log da simulação (tipo "sistema", fora da contagem de evidências do aluno) | princípio de evidência do projeto |

### 2.2 Requisitos não funcionais
| Id | Requisito | Como está | Verificação |
|---|---|---|---|
| RNF1 | Desempenho: não pesar no radar | Avaliação de 1 s: 0,05 ms; previsão a cada 15 s de simulação: 1,3 ms (60 anv) a 6,1 ms (300 anv) | `tests/ref/bench_supervisor.txt` |
| RNF2 | Acessibilidade: o alerta não depende só da cor | Símbolo diferente por nível (● ▲ ■) além da cor | WCAG 2.1, critério 1.4.1 (uso da cor) |
| RNF3 | Privacidade | Sem nome de pessoa em lugar nenhum; operador por código; sem indicativos reais | regra F4; e2e "nome recusado" |
| RNF4 | Rastreabilidade das regras | Toda regra numérica com fonte e "conferir edição vigente"; parâmetros de projeto marcados | `docs/manual_tecnico.md`, seção 18 |
| RNF5 | Sem ação automática | Recomendação só sugere; cada abertura e fechamento é clique do supervisor, registrado com o código dele | e2e |

## 3. Ponto de atenção (apontado ao idealizador)
**Vermelho acima do NRef é mais conservador que a norma.** A MCA 100-26 admite a carga entre o NRef e o NPico por até
19 min em 1 h; a medida ATFM vem depois disso, ou acima do NPico. Por isso a F1 mostra as duas coisas: o **vermelho**
(definição do idealizador: passou do NRef, hora de agir) e a marca **SAT** (o limite da norma). Um console vermelho
sem SAT ainda está dentro da tolerância da MCA.

## 4. Capacidade usada na F1 (a confirmar com o órgão)
| Tipo | T médio (projeto) | NRef/NPico (MCA 100-26, Anexo IV) | Origem do T |
|---|---|---|---|
| APP | 10 min | 8/9 (Tab. 18) | `data/efetivo_orgaos.json` (APP 600 s) |
| ACC | 20 min | 15/19 (Tab. 17) | `data/efetivo_orgaos.json` (ACC 1200 s) |
| APP final | — | Tab. 19 transcrita; nenhum setor marcado como final | lista `SETORES_FINAIS` vazia |

Os valores **declarados** pelo órgão (estudo de capacidade, decisão colaborativa) prevalecem sobre a tabela; o T real
de cada setor também. As tabelas foram transcritas da MCA 100-26 para `data/capacidade_setor.json`: conferir no PDF e
na edição vigente.

## 5. Parâmetros a validar com o supervisor
| Parâmetro | Valor F1 | Pergunta para a validação |
|---|---|---|
| `margemAmarelo` | 1 aeronave | O amarelo deve começar a 1 do NRef, a 2, ou só pela previsão? |
| `horizonteMin` | 20 min | 20 min bastam para chamar e posicionar o controlador para abrir o setor? |
| `PREVISAO_CADA_S` | 15 s | Previsão refeita a cada 15 s de simulação está boa? |
| `AlertasLRO.confirmaS` | 60 s | O NRM (carga normalizada) depois de 1 min até o NRef está bom? |
| Configuração inicial | um console por órgão (mínima) | Começar na mínima, na máxima (todos abertos) ou num agrupamento do órgão? |
| Escolha do setor a abrir | maior carga agora + máxima prevista | É o critério do supervisor? (alternativas: o setor de fronteira, o de maior previsão) |
| Lista de códigos do LRO | 16 códigos (`CODIGOS_LRO`) | Quais faltam ou sobram? Qual o modelo de LRO do órgão? |
| Formato do código da escala | 2 a 6 letras e algarismos, com algarismo | É o código usado na escala do órgão? |
| T de cada setor e setores finais | APP 10 min, ACC 20 min; nenhum final | Quais os valores declarados e quais setores são finais? |

## 6. Limitações da F1
- A previsão só conta as aeronaves já no cenário: chegadas e decolagens futuras não entram. Com plano de voo e AMAN
  (fase F3) a previsão passa a ver a demanda futura.
- "Agora" é pelo handoff (quem controla); "previsto" é pela posição prevista (dono do volume). Na fronteira os dois
  podem diferir por 1 minuto.
- O console do aluno fica travado: muda pela tela do controlador. Os demais setores são automáticos no simulador; a
  configuração do supervisor muda a soma de carga e a capacidade do console, não a pilotagem.
- O LRO vale para o cenário em curso: cenário novo, LRO novo. Exporte o CSV antes de reiniciar.
- A ação "Registrar no LRO" das contingências (`core/contingencia.ts`) ainda não escreve neste LRO: a ligação entra
  na F2, com o modelo de estados dos equipamentos (códigos RAD, ADS, VHF, RED, CON, FPL e RTN já existem).
- Mudar a função, o órgão ou o console do aluno refaz a configuração. O estado dos alertas e os minutos na hora
  seguem pelo nome do console.

## 7. Roteiro de validação e teste (para fazermos juntos)
Preparação: abra o simulador e deixe 60 aeronaves (padrão). Anote em cada passo **OK** ou **ajustar** e o porquê.

| # | Passo | Resultado esperado | OK / ajustar |
|---|---|---|---|
| 1 | Órgão APP-SP, Função Supervisor | Seção do supervisor aparece; "APP-SP: 13 setores em 1 console"; console ■ vermelho com SAT; recomendação "Abrir APP-SP …" | |
| 2 | No LRO, veja os primeiros registros | VRM e SAT do sistema (operador AUTO), cada um uma vez | |
| 3 | Clique no botão "Abrir …" da recomendação | 2 consoles; ABS no LRO com operador SUP1; o console que ficou não gera VRM de novo | |
| 4 | Repita o passo 3 até sumir a recomendação | Cada console até o NRef; "Nenhuma recomendação" | |
| 5 | Clique num console aberto; "Agrupar com" outro; "Fechar" | Os dois viram um console; AGS no LRO; se passar do NRef, a recomendação volta | |
| 6 | Operador = um nome (ex.: "Fulano"); Registrar | Recusado: "só o código da escala, nunca o nome"; nada registrado | |
| 7 | Operador = C07; Código RAD; Local APP-SP 05; Registrar | Registro aparece no LRO com C07 | |
| 7a | Local = "APP-SP (órgão)"; Registrar | Registro do órgão inteiro, sem setor | |
| 8 | Exportar CSV e abrir no Excel | Colunas T+, órgão, código, descrição, local, operador, origem; só o LRO do APP-SP; acentos corretos | |
| 9 | Velocidade 4× por alguns minutos | Amarelo pela previsão com os minutos até o NRef (ex.: "4′"); NRM 1 min depois de sair do vermelho; coluna min/h conta os minutos acima do NRef | |
| 10 | Órgão Todos, Função Instrutor; console do aluno APP-SP 05 | 48 setores dos 4 órgãos; "APP-SP 05 (aluno)" sem botões de abrir ou fechar; LRO dos 4 órgãos | |
| 10a | Instrutor registra RAD em "ACC-BS (órgão)"; depois Órgão ACC-BS, Função Supervisor | O supervisor do ACC-BS vê esse registro e não vê os do APP-SP | |
| 11 | Novo cenário (Reiniciar) | Configuração e LRO recomeçam (aviso na tela) | |
| 12 | Revisar a seção 5 | Decidir cada parâmetro de projeto | |

Testes automáticos já rodados: 16 unitários e 20 verificações no navegador (`tests/ref/bench_supervisor.txt`).

## 8. Próximo passo proposto (F1b, a validar): as funções de cada órgão
O idealizador lembrou (10/12/2026): a separação é por órgão de controle, ACC ou APP, e cada um tem supervisor,
coordenador, ATCO e assistente. A F1 já separa por órgão: supervisor e chefe veem só o seu órgão, só se agrupam setores
do mesmo órgão, a capacidade vem da tabela do ACC ou do APP e cada órgão tem o seu LRO. Faltam **Coordenador** e
**Assistente** na lista de funções. Proposta derivada das atribuições nos MOP (documentos dos órgãos, fora do
repositório):

| Função | O que vê | O que faz | Base |
|---|---|---|---|
| Supervisor | todos os setores do órgão: carga, alerta, recomendação, LRO | abre e fecha setores; registra no LRO | ICA 100-22, 5.2.1.5 a 5.2.1.8; MOP |
| Coordenador | os setores da sua região de coordenação, com carga e alerta | avisa o supervisor quando o NR pode ser excedido; participa do agrupamento e desagrupamento (o supervisor decide) | MOP APP-RJ (atribuições do coordenador); MOP APP-SP, 4.4.3 (uma posição coordenador para cada 3 a 5 posições de controle ativas) |
| ATCO | o próprio console | controla | — |
| Assistente | a carga do console em que trabalha (agora, prevista e NR) | avisa o coordenador ou o supervisor quando o NR pode ser excedido | MOP APP-RJ (atribuições do assistente) |

Perguntas para a validação: quais são as regiões de coordenação de cada órgão; e se o aviso do coordenador ou do
assistente entra no LRO (código novo) ou só aparece no painel do supervisor.

## 9. Fontes (conferir edição vigente)
- DECEA, MCA 100-26, *Capacidade ATC* (2025): definições de NRef, NPico e saturação; regra dos 19 min;
  Anexo IV (Tab. 17, 18 e 19; agrupamento sem valor declarado).
- DECEA, ICA 100-22, *Serviço de Gerenciamento de Fluxo de Tráfego Aéreo* (2023), 5.2.1.5 a 5.2.1.8: gestão dinâmica da
  capacidade pela configuração de setores.
- DECEA, ICA 63-33 (2023, mod. 1), 1.3.43: definição do LRO.
- DECEA, ICA 81-4, *Programa para Prevenção de Ocorrências de Incursão em Pista na Prestação dos Serviços de Tráfego
  Aéreo* (2026), cap. 1, XXVII: "Todas as Ocorrências de Tráfego Aéreo devem ser, obrigatoriamente, registradas em LRO".
- ICAO Doc 9426, *Air Traffic Services Planning Manual*: setorização e carga de trabalho.
- W3C, WCAG 2.1, critério 1.4.1 (uso da cor).
