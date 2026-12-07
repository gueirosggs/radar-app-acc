# MÓDULO — TREINO BÁSICO E AVALIAÇÃO DE DESEMPENHO ATCO
Projeto: Radar APP/ACC — CRCEA-SE (acrescentar ao prompt principal do projeto)
Idealização, concepção operacional, requisitos, orientações e validação crítica: Gilmar Gueiros da Silva.

## 0. Princípios (não negociáveis)
- O sistema produz EVIDÊNCIA. Não decide habilitação, prorrogação ou desligamento. A decisão segue a
  ICA 100-18 (Habilitação Técnica para ATCO, em vigor desde 01/12/2020) e a cadeia de comando.
- Nenhum resultado de simulador é critério automático de reprovação.
- Toda regra numérica cita a norma de origem no código (comentário + tabela `normas.json`) com o rótulo
  "conferir edição vigente".
- Medir antes e depois de cada mudança; testes de aceite obrigatórios (seção 6).
- Dados pessoais de desempenho: acesso por papel (aluno, instrutor, avaliador, chefia),
  nunca exibidos nominalmente fora da cadeia de avaliação; retenção configurável.

## 1. Referências a registrar em `normas.json`
Nacionais: ICA 100-18 (2020); ICA 63-47 SGPO (revogou a CIRCEA 100-72 em 23/12/2025);
ICA 100-37 Serviços de Tráfego Aéreo (Portaria DECEA/DNOR1 nº 1.537/2024; 2ª alteração em vigor
desde 26/11/2026); NSCA 10-2 (relatórios exportados).
Internacionais: OACI Anexo 1; Doc 9868 PANS-TRG; Doc 10056 Vol. I (2ª ed., 2022);
Doc 4444 PANS-ATM item 8.7.3.4 (esteira); Regulamento (UE) 2015/340 (+ emenda CBTA); EUROCONTROL FEAST.
Literatura: Parasuraman & Riley (1997); Endsley (1988, SAGAT); Hart & Staveland (1988, NASA-TLX).

## 2. Modelo de dados (núcleo)
- `Aluno {id_pseudonimo, orgao_alvo, fase (basico|estagio|habilitado), inicio}` — nome real só no
  módulo de cadastro restrito.
- `Competencia` (enum, quadro OACI Doc 10056/PANS-TRG): consciencia_situacional,
  gestao_trafego_capacidade, separacao_conflitos, comunicacao, coordenacao, situacoes_fora_rotina,
  solucao_problemas_decisao, autogestao, gestao_carga_trabalho, trabalho_equipe.
- `Exercicio {id, bloco (A|B|C|D), orgao (TODOS|TWR|APP|ACC), parametros, competencias[]}`
- `Tentativa {id, aluno, exercicio, inicio, fim, metricas{}, sagat?, nasa_tlx?, modo_sem_ferramentas}`
- `SessaoEstagio {id, aluno, orgao, posicao, data, horas, movimentos_hora, cenario (normal|pico|fora_rotina),
   instrutor, notas_por_competencia{}, intervencoes[{tipo: sugestao|correcao|assumiu, competencia, hora}]}`
- `Evento` (linha do tempo): toda tentativa, sessão, alerta e decisão registrada com data e hora.

## 3. Exercícios
### Bloco A — Básico (OP18)
A1 Proa no olho (erro °, tempo s) · A2 Distância no olho na escala da tela (erro NM e %) ·
A3 Rumo de aerovia sem rótulo (erro °) · A4 Vídeo-mapa mental: posicionar fixos de memória (NM até o real) ·
A5 Rosa dos ventos:
- 4 aeronaves (N, E, S, W) ou 8 (N, NE, E, SE, S, SW, W, NW), radiais opostas duas a duas, todas à mesma
  distância do centro (30 ou 50 NM), mesmo nível (padrão FL150), mesma velocidade (padrão 250 kt),
  proa = radial + 180°. Sem instrução, todas se encontram no centro.
- Instruções: curva à direita/esquerda X°, proa XXX, direto ao gate. Razão de curva 3°/s (configurável).
- Gate: 10 NM de largura (±5 NM), centrado no prolongamento da radial de entrada, lado oposto, à mesma
  distância inicial.
- Sucesso: TODAS (as 4 ou as 8) atravessam o gate sem perda de separação.
- Mínimo: 5 NM (padrão) ou 3 NM — citar ICA 100-37.
- Nota: sucesso, total de instruções (ideal 2/aeronave = 8 ou 16; aceitável 3/aeronave = 12 ou 24;
  acima de 3 = abaixo do padrão), menor separação (NM), tempo até a última passar pelo gate.
- Níveis: 4@50 → 4@30 → 8@50 → 8@30 com mínimo de 5 NM.

### Bloco B — Aptidão (referência de método: FEAST)
B1 Projeção a 2 min (erro de posição NM) · B2 Conflito ou não, exposição 5 s (acertos, falsos alarmes,
tempo) · B3 Memória de etiqueta com tela oculta (% itens) · B4 Tarefa dupla: vetorar + atender chamadas
(queda de desempenho) · B5 Varredura com distratores (tempo de detecção, eventos perdidos).

### Bloco C — Por órgão
C-APP1 Sequenciar 6–12 chegadas com esteira (espaçamento real × exigido na cabeceira — Doc 4444 8.7.3.4:
H→H 4, H→M 5, H→L 6, M→L 5 NM; milhas extras voadas) · C-APP2 Fusão de fluxos SBGR/SBSP (perdas de
separação, atraso) · C-ACC1 Setor com cruzamentos e transferências (antecedência da detecção, coordenações
corretas) · C-TWR1 Pista única com pousos e decolagens intercalados (uso da pista, arremetidas provocadas).

### Bloco D — Fora da rotina
Falha de comunicação, emergência, troca de pista em uso, área de mau tempo bloqueando setor
(tempo para reorganizar, perdas de separação durante a mudança).

### Medidas complementares
SAGAT: congelar cenário em instante aleatório e perguntar posição/nível/proa (escore %).
NASA-TLX: questionário ao fim de cada tentativa.
Modo "sem ferramentas": oculta régua de distância e rumo, vetor de velocidade, STCA, rumos de aerovia e rosa.

## 4. Indicação de perfil (TWR / APP / ACC)
Saída = perfil de forças e lacunas por competência e por bloco, com os exercícios que mais pesaram.
Pesos iniciais por órgão em `perfil_pesos.json`, EDITÁVEIS e validados pelos instrutores
(TWR: B4, B5, C-TWR; APP: A5, B1, C-APP; ACC: B2, C-ACC). Texto fixo na tela:
"Indicação de apoio. Complementa a avaliação psicológica; não a substitui."

## 5. Avaliação no estágio e painel
- Indicador principal: intervenções do instrutor por hora, por tipo e por competência, em série temporal.
- Horas brutas e horas ponderadas por complexidade (horas × fator do cenário × movimentos/hora;
  fatores em configuração).
- Nota por competência por sessão (escala a definir com os instrutores).
- Concordância entre avaliadores (dispersão das notas de instrutores diferentes em sessões equivalentes).
- Alerta de platô: competência sem melhora em N sessões consecutivas (N configurável).
- Diagnóstico assistido: para cada aluno em alerta, mostrar quais das 5 hipóteses os dados sustentam
  (estagnação em competência, pouca exposição, avaliação inconsistente, perfil, dependência do instrutor).
- Painel: curva de aprendizado por competência, simulador × estágio real lado a lado, linha do tempo,
  relatório semanal registrado e exportável (PDF/DOCX), sem repetir informação entre seções.
- Campo `ref_ica_100_18` em cada métrica para mapear aos itens e fichas oficiais (preencher após leitura
  do texto vigente).

## 6. Testes de aceite (obrigatórios no CI)
Rosa dos ventos — referência (script `tests/ref/rosa_ref.py`), 250 kt, mesmo nível, curva 3°/s,
mesma instrução para todas, 2ª proa no través do centro direto ao centro do gate. Tolerância ±0,3 NM:

| Cenário | +10° | +15° | +20° | +30° | Gate |
|---|---|---|---|---|---|
| 4 anv, 30 NM | 7,3 | 10,5 | 13,4 | 17,8 | 4/4 |
| 4 anv, 50 NM | 12,0 | 17,4 | 22,1 | 29,2 | 4/4 |
| 8 anv, 30 NM | 3,9 | 5,7 | 7,2 | 9,6 | 8/8 |
| 8 anv, 50 NM | 6,5 | 9,4 | 11,9 | 15,8 | 8/8 |

Outros: STCA com casos unitários; permissões por papel (aluno não vê dados de outro aluno);
toda métrica exibida tem fonte/definição acessível; exportação do relatório semanal gera arquivo válido.

## 7. Fases
F1 núcleo de dados + bloco A (com A5) + registro de tentativas
F2 blocos B e D + SAGAT/NASA-TLX
F3 bloco C por órgão
F4 avaliação de estágio + painel + relatório semanal
F5 mapeamento à ICA 100-18 vigente e integração com o SGPO (ICA 63-47), conforme autorização
