PROJETO: Radar APP/ACC — CRCEA-SE (visões 2D e 3D)
Idealização, concepção operacional, requisitos, orientações e validação crítica: Gilmar Gueiros da Silva.

OBJETIVO
Simulador/visualizador radar de APP e ACC para a área de jurisdição do CRCEA-SE:
TMA-SP, TMA-RJ e as partes dos ACC-CW e ACC-BS que as envolvem.
Duas visões da MESMA fonte de dados: 2D (tela estilo STARS) e 3D (aeronaves na altitude real),
mais um modo lado a lado com a seleção sincronizada.

STACK
Vite + TypeScript. Núcleo sem dependência de desenho. 2D em Canvas 2D. 3D em Three.js (OrbitControls).
Espaço aéreo em GeoJSON com propriedades {nome, orgao, piso_ft, teto_ft, fonte, vigencia}.

ESTRUTURA
/core      sim.ts (cinemática), airspace.ts (aeronave dentro de polígono e faixa de altitude → setor dono),
           alerts.ts (STCA + esteira), events.ts (log com horário), projection.ts (lat/lon → NM locais)
/data      airspace/*.geojson, airports.json (SBSP, SBGR, SBKP, SBMT, SBSJ, SBRJ, SBGL, SBJR, com cabeceiras
           e rumo verdadeiro), coast.geojson, delegacao.json
/view2d    tela STARS
/view3d    cena 3D
/ui        painel, filtros, linha do tempo
/tests     testes unitários e de aceite (inclui tests/ref/rosa_ref.py — referência congelada)

REQUISITOS — 2D
- Etiqueta: L1 = indicativo; L2 = altitude em centenas de pés + GS em dezenas de nós (ex.: "040 21").
  Formato estendido opcional: CFL, seta de subida/descida, tipo e categoria de esteira.
- Rastro de 5 plotes, linha de projeção, atualização por varredura radar configurável (padrão 4–5 s).
- Zoom e pan, anéis de distância, régua de distância e rumo, anel laranja na aeronave selecionada.
- Filtro por posição de console (APP-SP, APP-RJ, ACC-CW, ACC-BS): aeronaves da posição em destaque,
  as demais esmaecidas.
- Temas de tela trocáveis (STARS, cinza estilo SAGITARIO, personalizado) com razão de contraste calculada.

REQUISITOS — 3D
- Altura = altitude real × fator de exagero vertical (controle deslizante, padrão 5×).
- Linha vertical até o solo e anel de seleção projetado no chão.
- Volumes translúcidos de TMA, setores de ACC e corredor, cada um com seu piso e teto.
- Etiqueta como sprite com o mesmo conteúdo do 2D.
- Câmeras: órbita livre e "seguir aeronave".
- Réguas didáticas: separação (3/5 NM, 1.000 ft) e esteira.

NÚCLEO E REGRAS
- Mínimos configuráveis e citados no código: ICA 100-37 (radar TMA/rota; Portaria DECEA/DNOR1 nº 1.537/2024,
  2ª alteração em vigor desde 26/11/2026) e ICAO Doc 4444 item 8.7.3.4
  (esteira: H→H 4, H→M 5, H→L 6, M→L 5 NM). Marcar "conferir edição vigente".
- STCA: par de aeronaves abaixo do mínimo horizontal E abaixo de 1.000 ft na vertical.
- Esteira: chegadas na mesma pista ordenadas pela distância até a cabeceira.
- Ponte aérea: corredor pertence ao ACC-CW. delegacao.json guarda as fases com datas
  (APP-SP+APP-RJ → APP-SP → APP-RJ vigente; datas a informar). As transferências obedecem à fase escolhida.
- Transferências de controle e alertas vão para a linha do tempo de eventos.

DADOS
- Fase 1: polígonos ILUSTRATIVOS, marcados como tais na interface, e tráfego fictício
  (indicativos fictícios; chegadas ILS em SBSP 17R/35L, SBGR, SBKP, SBRJ, SBGL; ponte aérea SBSP↔SBRJ;
  sobrevoos de ACC em FL330–390).
- Fase 2: substituir pelos limites da AIP Brasil ENR 2.1 (AISWEB/DECEA) e permitir reprodução de ADS-B
  (formato do Sequentia KPI).
- Nenhum dado operacional restrito no repositório.

ENTREGAS POR FASE (medir antes e depois de cada fase)
F1 núcleo + 2D | F2 3D | F3 lado a lado + linha do tempo | F4 dados oficiais + ADS-B | F5 transferência para a TWR (Sequentia TWR)
Critérios de aceite: 60 fps com 150 aeronaves; o setor dono no 2D é igual ao do 3D;
STCA testado com casos unitários; toda regra numérica com fonte citada.

ANEXO: Modulo_Avaliacao_ATCO_prompt_Code.md (treino básico OP18, avaliação de desempenho, testes de aceite).
