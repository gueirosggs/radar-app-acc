# Manual técnico — catálogo de parâmetros

Regra do idealizador (08/12/2026): **todo parâmetro usado no sistema fica catalogado aqui**, com valor, onde
está no código, fonte e situação. Quem mudar um valor no código muda esta tabela no mesmo commit.

Situação: **norma** = tirado de norma ou documento oficial (sempre "conferir edição vigente"); **decisão** =
escolhido pelo idealizador; **projeto** = valor de projeto, a validar com instrutores; **físico** = constante
física/padrão; **derivado** = calculado de outro dado catalogado. Nenhum parâmetro reprova aluno sozinho.

Atualizado em 08/12/2026. Fontes completas das normas: `data/normas.json`.

## 1. Geografia e tela
| Parâmetro | Valor | Código | Fonte | Situação |
|---|---|---|---|---|
| Declinação magnética | 22° W (mag = verd + 22) | `core/geo.ts` `DECLINACAO_W_PADRAO`; `cfg.declinacaoW` | decisão; conferida pelas pistas SBSP/SBKP/SBRJ (22,5–23,1° W); conferir carta/WMM | decisão |
| Origem da projeção | 23,2° S, 44,9° W | `core/projection.ts` `PROJ_CRCEA_SE` | escolha de centro da área | projeto |
| Raio da Terra | 3.440,065 NM | `core/projection.ts` `RAIO_TERRA_NM` | raio médio 6.371.008,8 m | físico |
| Período de varredura | 4,5 s (4 / 4,5 / 5) | `cfg.periodoVarreduraS` | prompt principal (4–5 s) | projeto |
| Piscar de alerta | 2 Hz | `view2d/temas.ts` `PISCA_HZ` | estudo de IHM (`docs/estudo_ihm_desempenho_pseudopiloto.md`) | projeto |
| Pistas em uso | SBSP 17R, SBGR 10L, SBKP 15, SBRJ 20L, SBGL 10 | `core/cenario.ts` `PISTAS_EM_USO` | ilustrativo (Fase 1) | projeto |
| Paralelas como pista única | afastamento < 760 m | `data/airports.json` `_regra_paralelas` | ICAO Doc 4444 | norma |
| Polígonos TMA/ACC, corredor, costa | ilustrativos | `data/airspace`, `data/coast.geojson`, `data/delegacao.json` | regra da Fase 1 | projeto |
| Espaço aéreo selecionável (painel: **Setorização**) | `padrao` · `setorizado` · `aip-vigente` (padrão da interface desde 09/12/2026) · `tma-sp-2000` | `cfg.espaco`, `ESPACOS` (`core/cenario.ts`); URL `?espaco=`; `main.ts` | pedido do idealizador (08 e 09/12/2026) | projeto |
| Alarme sonoro dos conflitos | amarelo (brando, uma vez): STCA previsto e esteira; vermelho (ação imediata): STCA perda, repete a cada 3 s até "Reconhecer" ou o fim do conflito; só pares com aeronave do console (instrutor/geral: todos). Sons: amarelo 660→880 Hz senoide 0,15 s vol. 0,15; vermelho 6 pulsos 1000/750 Hz quadrada 0,12 s vol. 0,3; ligado por padrão | `AlarmeSonoro`, `REPETE_S` (`core/alarme_sonoro.ts`), `SONS`, `tocar` (`ui/som.ts`), `avaliarSom` (`main.ts`) | pedido do idealizador (11/12/2026); cores: 14 CFR 25.1322 e FAA AC 25.1322-1 (warning vermelho/ação imediata, caution âmbar); ICAO Anexo 10 Vol IV cap. 4 (ACAS II TA/RA); STCA: EUROCONTROL STCA Specification (som: escolha local) | conferir edição vigente; valores dos sons: projeto |
| Grade de voos: fonte | ANAC SIROS API `api/voos?dataReferencia=ddmmaaaa` (voos registrados, UTC); base embutida seg 14/12, sáb 19/12, dom 20/12/2026; importação de novo arquivo pelo painel (fica no navegador) | `tools/importar_siros.py`, `data/siros_grade.json`, `importarSiros` (`core/grade.ts`), `ui/grade_ui.ts` | ANAC, Res. 440/2017; pedido do idealizador (11/12/2026): indicativos reais | dado público; conferir vigência da grade |
| Grade: hora local | UTC−3, sem horário de verão | `FUSO_LOCAL_H` (`core/grade.ts`) | Decreto nº 9.772/2019 (revoga o horário de verão) | conferir |
| Grade: táxi | saída 15 min (calço → decolagem); chegada 5 min (pouso → calço); ajustáveis no painel | `OPCOES_GRADE_PADRAO.taxiOutMin/taxiInMin` | projeto; táxi de chegada igual ao simulador de torre (v5.20.0); referência de tempo ADICIONAL: DECEA, Relatório de Performance ATM 2025, KPI 02 (≤ 3,5 min) e KPI 13 (≤ 2 min) | projeto; medir por aeródromo |
| Grade: portão → pouso | SBGR 19 · SBSP 16 · SBKP 14 · SBRJ 15 · SBGL 14 min | `PORTAO_POUSO_MIN` (`core/grade.ts`) | medido no motor (mediana, seg 10–11:30 UTC, seed 1; `tests/ref/bench_grade_siros.txt`) | medido; refazer se a rota de chegada mudar |
| Grade: espaçamento na entrada | 2 min entre partidas do mesmo aeródromo e entre chegadas do mesmo portão | `ESPACAMENTO_MIN` (`core/grade.ts`) | ICAO Doc 4444 cap. 5 (separação por tempo entre partidas); ICA 100-37 | conferir edição vigente |
| Grade: sobrevoo | entra 15 min antes do ponto da reta mais próximo do centro do CRCEA-SE; hora no ponto por interpolação linear decolagem→pouso; FL 330/350/370 (rumo magnético 000–179) ou 340/360/380 pela soma dos caracteres do indicativo | `gradeParaRoteiro` (`core/grade.ts`) | ICA 100-12/Anexo 2 (semicircular); antecedência e escolha do nível: projeto | projeto |
| Grade: par dentro da área | SBSP↔SBRJ = ponte aérea; outro par: partida e, se a chegada entrar ≥ 35 min depois da decolagem, também a chegada | `gradeParaRoteiro` | projeto (um indicativo não pode estar duas vezes no ar) | projeto |
| ACAS: níveis de sensibilidade | SL2 <1.000 ft AGL (só TA); SL3 <2.350 ft AGL; SL4 <5.000; SL5 <10.000; SL6 <20.000; SL7 <42.000 e acima; τ TA/RA 20/—, 25/15, 30/20, 40/25, 45/30, 48/35 s; DMOD TA/RA 0,30/—, 0,33/0,20, 0,48/0,35, 0,75/0,55, 1,00/0,80, 1,30/1,10 NM; ZTHR TA 850 (1.200 acima de FL420), RA 600/700 (800 acima de FL420) ft | `nivelSensibilidade`, `avisoPar` (`core/acas.ts`) | FAA, Introduction to TCAS II v7.1 (2011), tabela 3; OACI Anexo 10 Vol. IV cap. 4 | conferir edição vigente |
| ACAS: equipagem, altura e coordenação | equipadas: esteira ≠ L; altura = altitude − elevação do aeródromo mais próximo; RA mantido até a distância parar de diminuir; dois RAs no mesmo sentido → o de maior indicativo inverte (no lugar do endereço modo S); sem RA novo se a passagem prevista (HMD) > DMOD do RA; pré-filtro 15 NM / 5.000 ft | `equipado`, `avisosAcas`, `avisoPar` (`core/acas.ts`); `ELEV_AERO` (`core/cenario.ts`) | simplificação de projeto do TCAS II v7.1 (sem reversão, sem RA de ajuste de razão, sem inibição de descida perto do solo) | projeto |
| Resposta do piloto ao RA | reação 5 s; razão 1.500 ft/min; relato "TCAS RA" 12 s depois do RA; "livre de conflito, retornando FLxxx" no fim; "FLxxx reassumido" a 50 ft do nível; instrução de nível/proa/rota/direto durante o RA: "impossibilitado, aviso de resolução" (recusada); retorno não completado em 180 s encerra o registro; só nos roteiros com `respostaRa` (FO-17) | `PARAM_RA` (`core/acas.ts`); `respostaRa`, `instruir` (`core/cenario.ts`) | 5 s/0,25 g: OACI carta AN 11/19-02/82 (2002) Anexo B; 1.500 ft/min: FAA TCAS II v7.1; Doc 4444 (16.ª ed., Emenda 14) 15.7.3.2–15.7.3.3 e 12.3.1.2 r)–y); MCA 100-16/2025 art. 69–72; 12 s e 180 s: projeto | conferir edição vigente |
| Ocorrência: abertura, janela e fecho | abre com TA, RA ou perda de separação STCA (TMA 3 NM, rota 5 NM; 1.000 ft); fecha 60 s depois do último evento; gravação desde 120 s antes; buffer de 900 s; fonia = eventos do log de 120 s antes até o fecho, menos transferência, STCA e esteira | `PARAM_OCORRENCIA`, `RegistroOcorrencias` (`core/acas.ts`); `aoFechar` (`core/cenario.ts`) | projeto (janelas); mínimos: ICA 100-37 / Doc 4444 8.7.3; abertura pela perda: Doc 4444 15.7.2.3 (relato só com mínimo infringido) | projeto |
| Ocorrência: classificação preliminar | risco crítico: ≤ 0,5 NM e ≤ 500 ft; risco potencial: abaixo do mínimo horizontal E de 1.000 ft sem chegar ao crítico; senão "sem perda de separação"; categoria OACI aproximada A/B/C | `PARAM_OCORRENCIA.criticoNm/criticoFt`, `CATEGORIA_ICAO` (`core/acas.ts`) | ICA 81-4/2026 art. 4º; Doc 4444 (16.ª ed., Emenda 14) 16.3.2 e cap. 1 (A–D, sem distâncias numéricas) | evidência, não veredito; conferir edição vigente |
| Sensor da revisualização | radar secundário (SSR modo C/S) simulado, varredura 4,5 s, plote marcado 'R'; ADS-B ('A') só na F4 | `SENSOR_VIGILANCIA`, `PloteGravado` (`core/acas.ts`) | projeto | projeto |
| Painel técnico em janela separada | janela de 440 × 900 px; verifica a cada 1 s se foi fechada e devolve o painel | `montarDestaquePainel` (`ui/painel_janela.ts`) | pedido do idealizador (11/12/2026); tamanho e intervalo: projeto | projeto |
| Desvio de nível não autorizado | item de roteiro `desvioNivel {aposS, nivelFt}`: a aeronave muda de nível sem fala; só nota do instrutor no log | `desvioNivel` (`core/roteiro.ts`), `pedidosPiloto` (`core/cenario.ts`) | projeto (FO-17) | projeto |
| Grade: aeródromo estrangeiro | ponto aproximado por região ICAO (1ª ou 2 primeiras letras), só para direção e cruzamento | `REGIOES` (`tools/importar_siros.py`); marca `1` em `aerodromos` | projeto | aproximado |
| Mapa: realce dos setores (visualização temporária) | caixa "Setores: cores e preenchimento"; desligado por padrão. Cores: APP-SP #2ecc71, APP-RJ #1fb5f0, ACC-CW #e056e0, ACC-BS #f5a623; traço: APP contínuo, ACC-CW tracejado [12, 6], ACC-BS traço-ponto [14, 4, 2, 4]; linha 2 px; preenchimento α 0,10/0,20 alternado entre setores do órgão (sobreposição escurece); legenda no canto inferior esquerdo. Só imagem | `realceSetores`, `VISUAL_SETORES`, `ALFA_REALCE` (`view2d/tela.ts`), caixa `#realce` (`ui/painel.ts`) | pedido do idealizador (11/12/2026) | projeto |
| Mapa: órgãos desenhados | APP-SP, APP-RJ, ACC-BS, ACC-CW (ACC-RE e ACC-AO só na posse do espaço); volumes "(complemento)" não desenhados | `ORGAOS_MAPA`, `op.orgaosMapa` (`view2d/tela.ts`) | pedido do idealizador (09/12/2026) | projeto |
| Mapa: Visão geral (abertura do simulador desde 09/12/2026) | enquadra os setores dos órgãos do mapa na rotação da imagem, margem 4%, zoom 0,6–40 px/NM | `Tela2D.enquadrar`, botão `#geral` (`ui/painel.ts`) | pedido do idealizador (09/12/2026) | projeto |
| Órgãos de controle da área | 4: APP-SP, APP-RJ, ACC-BS, ACC-CW (painel, mapa, quadro); ACC-RE e ACC-AO ficam só automáticos | `ORGAOS_MAPA` (`view2d/tela.ts`), `ORDEM` (`ui/painel.ts`) | pedido do idealizador (09/12/2026) | projeto |
| Mapas e submapas | Mapa: Geral (4 órgãos) ou um órgão (demais esmaecidos a 30%, sem rótulo); Submapa: um setor (contorno 3,2 px, preenchimento 12%), enquadrado; o mapa segue o console escolhido | `op.orgaoFoco`, `op.setoresFoco`, `enquadrar(alvos)` (`view2d/tela.ts`); `aplicarMapa` (`ui/painel.ts`) | pedido do idealizador (09/12/2026) | projeto |
| Posição supervisor | Cenário "Supervisor": sem console (todo tráfego em destaque), mapa geral e quadro dos setores (aeronaves sob controle por setor pelo handoff, total por órgão, frequência; clique abre o submapa) | `aplicarSupervisor`, `desenharQuadro` (`ui/painel.ts`) | pedido do idealizador (09/12/2026) | projeto |
| Seleção do exercício no painel | Cenário (APP · ACC · APP e ACC · TWR desabilitado até a integração · Básico Radar ATM002 → `basico.html`) → Órgão (prefixo do setor; ordem APP-SP, APP-RJ, ACC-CW, ACC-BS, ACC-RE, ACC-AO; "Todos") → Setores (observação, órgão completo, um setor, agrupamentos) | `CENARIOS`, `ORDEM`, `orgaosDoCenario`, `preencherConsoles` (`ui/painel.ts`) | pedido do idealizador (09/12/2026) | projeto |
| Seletor da fase do corredor SP-RJ | **retirado do painel** (sem sentido operacional na AIP vigente); o motor segue em `fase_vigente` de `data/delegacao.json` nas setorizações ilustrativas | `cfg.fase` (`core/cenario.ts`) | pedido do idealizador (09/12/2026) | projeto |
| Setorizado: APP-SP | 1 final (20 NM no meio SBSP–SBGR, solo–7.000 ft); 2 norte / 3 sul (até FL145); 4 alto (FL145–FL195) | `tools/gerar_setorizacao_ilustrativa.py` | ilustrativo (projeto) | projeto |
| Setorizado: ACC-CW e ACC-BS | divisão em 45°W (oeste/leste) e FL245 (baixo/alto): setores 1–4 | idem | ilustrativo (projeto) | projeto |
| Corredor SP-RJ: eixo | 090/270°M (068/248°V com 22°W), centro no meio SBSP–SBRJ; 120 × 30 NM; 6.000 ft–FL195 | `tools/gerar_espaco_ilustrativo.py` (`EIXO_MAG`, `faixa`); `core/cenario.ts` `EIXO_CORREDOR` | decisão do usuário 08/12/2026 (paralelo à base da tela em norte magnético); **suposição de desenho: conferir AIP ENR 3 / ENRC** | a validar |
| Ponte aérea: trilha | 5 NM à direita do eixo; entrada e saída a 25 NM do centro; cruzeiro 15.000 (090°M) / 16.000 ft (270°M); saída a 11.000 ft | `trilhaPonte`, `PONTE_ENTRADA_NM`, `novaPonte` | projeto; semicircular ICA 100-12 / Anexo 2 (conferir edição vigente) | projeto |
| Setorizado: corredor SP-RJ | titular → ACC-CW 3; delegado ao APP-SP → APP-SP 2 | `ESPACOS[1].apelidos` | projeto | projeto |
| AIP vigente: setores | TMA-SP 01–13, TMA-RJ 01–07 (+ frações 03F e 04F, do 03 e do 04), FIR Curitiba 05–11/17/18, FIR Brasília 01A/01B/02/03 (L/U em FL350), 04–09, 10A–C, 12, 18; vizinhos FIR Recife 15 (ACC-RE) e FIR Atlântico 08 (ACC-AO, só HF) (50 setores) | `data/variantes/aip_vigente.geojson`, `tools/importar_setores_aip.py` | AIP Brasil ENR 2.1, AIRAC A 23-2026, vigente 26/11/2026 | conferir edição vigente |
| AIP vigente: área de recorte | setor de FIR entra se tiver vértice em 26°30'S–19°S × 49°30'W–40°30'W ou cobrir um ponto da grade de 0,25° dessa caixa | `CAIXA` (importador) | projeto (mesma caixa dos ACC ilustrativos) | projeto |
| AIP vigente: piso da TMA | piso publicado em FT (5500/6500/1000 FT AMSL) → solo no simulador (CTR da AD 2.17 não importada); publicado em `piso_aip_ft` | importador | projeto | a conferir |
| AIP vigente: prioridade | TMA: 60 + (25000 − teto)/1000 (setor embutido de teto mais baixo vence); ACC: 10 | importador | projeto (leitura da sobreposição) | a conferir com MODOP |
| AIP vigente: envelope da TMA | camada do teto do setor ao teto da TMA (FL245, "X 1 TMA") sem setor publicado → complemento do setor de baixo, prioridade 20 | `envelopes`, complementos (importador) | AIP ENR 2.1 (envelope); atribuição: projeto | a conferir com MODOP |
| AIP vigente: excluídos | setores "F" que repetem a área de outro setor (SP 02F/03F, CW 06F/18F: 100% coberta, medido) e BS 07A/07B (alternativas sobrepostas) | `EXCLUIR` e regra dos "F" (importador) | projeto | a conferir |
| AIP vigente: limites do MOP | TMA-RJ SECT 02 = T-2 (SCR): 6500 FT (excl.) / 1000 FT no lugar de FL245 / 6500 FT; no simulador, do solo a 6500 FT, prioridade 78 (vence no corredor); sem complemento (acima: 03/03F, 04F) | `LIMITES_MOP`, `SEM_COMPLEMENTO` (`tools/importar_setores_aip.py`); publicado em `limites_aip`, MOP em `limites_mop` | MOP do APP-RJ 2026/01, setorização (fig. 3); decisão do idealizador (11/12/2026) | conferir edição vigente |
| AIP vigente: frações "F" | TMA-RJ 03F → APP-RJ 03 (6500 FT–FL120; ao solo no simulador); 04F → APP-RJ 04 (FL120–FL195 + complemento até FL245); o 03F não tem complemento (o 04F está acima). Antes (até 11/12/2026) ficavam fora e 15,6% da área lateral da TMA-RJ caía no ACC-CW 08 | `FRACOES`, `SEM_COMPLEMENTO` (`tools/importar_setores_aip.py`) | AIP ENR 2.1, A 23-2026 (PRI do 03F/04F = a do 03/04; ≈ 83% da área sem outro setor, medido); MOP do APP-RJ 2026/01, setorização (figs. 4 e 5) | corrigido em 11/12/2026; conferir edição vigente |
| AIP vigente: UNL / GND | 60000 ft / 0 ft | importador | projeto (igual aos ACC ilustrativos) | projeto |
| AIP vigente: frequências | PUBLICADAS: PRI do indicativo de controle (CONTROL/CENTER) de cada setor, sem FIS/METEORO; várias PRI juntas com "/"; sem PRI → SRY (FIR Brasília 01AU) | `data/frequencias_aip.json`, `escolher_frequencias` (importador) | AIP ENR 2.1, A 23-2026; decisão do idealizador (09/12/2026) | conferir edição vigente |
| Cenários de treino (AIP vigente) | APP-SP (13 setores), APP-RJ (7), ACC (CW + BS na área, 28); demais setores automáticos por regra | `ESPACOS[].agrupamentos` (3 primeiros) | idealizador (09/12/2026) | projeto |
| TMA-SP 2000: frequências | S1 134,900 · S2 133,850 · S3 135,750 · S4 125,750 · S5 132,100 · VFR 129,500 | `frequencias_ilustrativas.json` | idealizador (09/12/2026), de memória operacional; sem documento da época | a conferir |
| Frequências por órgão/setor (variantes ilustrativas) | fictícias, 118,000–136,975 MHz, canais de 25 kHz, sem 121,500 | `data/frequencias_ilustrativas.json`, `frequencia()` | Anexo 10 Vol. V (faixa; conferir edição vigente); valores de projeto | projeto |
| TMA-SP 2000: contorno | corpo de 40 NM (meio SBSP–SBGR) + cabeça de 25 NM em 22°57'S 46°51'W; solo–FL195 | `tools/gerar_tma_sp_2000.py` | reconstrução ilustrativa ("boneco de neve"); trocar pela carta da época | a validar |
| TMA-SP 2000: finais S4/S5 | 12 NM no aeródromo, solo–6.000 ft, cortadas pela mediatriz SBSP–SBGR | idem | reconstrução ilustrativa | a validar |
| TMA-SP 2000: S1/S2 | 1.500–13.500 ft, divididos na latitude de SBGR | idem | reconstrução ilustrativa | a validar |
| TMA-SP 2000: S3 | 13.500 ft–FL195, toda a TMA; recebe o corredor delegado ao APP-SP (`apelidos`) | idem; `ESPACOS[1].apelidos` | reconstrução ilustrativa | a validar |
| TMA-SP 2000: VFR | solo–1.500 ft fora das finais | idem | reconstrução ilustrativa | a validar |
| TMA-SP 2000: prioridades | finais 60 > S3 50 > S1/S2 40 > VFR 35 | idem | projeto | projeto |
| Rótulo dos setores de ACC | nome; FL piso–teto · frequência; centro da parte visível (margem 30 px; 40 px embaixo); empilhados a cada 30 px | `view2d/tela.ts` `centroVisivel`, `desenharFundo` | projeto | projeto |
| Orientação da tela | norte magnético no alto: rotação = `cfg.declinacaoW` (22°, sentido horário); desligável (norte verdadeiro) | `view2d/tela.ts` `rotacaoGraus`, `OpcoesTela.norteMagnetico`; painel "Norte"; `?norte=V` | decisão do usuário 08/12/2026; declinação: ver linha acima (conferir carta/WMM) | decisão |
| Criticidade na subtela de comandos | vermelho: handoff recebido, limite a ≤ 60 s sem oferta, STCA perda; âmbar: transferência de comunicação pendente, oferta feita, STCA previsto | `ui/painel.ts` `desenharHo` | projeto (mesmas cores dos alertas) | projeto |
| Várias telas: canal | `radar-app-acc/espelho/v1` (BroadcastChannel; mesmo navegador) | `core/espelho.ts` `CANAL_ESPELHO` | projeto | projeto |
| Várias telas: silêncio para tirar a tela da lista | 10 000 ms (sinal `vivo` a cada 3 000 ms) | `REPLICA_SILENCIO_MS`; `main.ts` `iniciarSetor` | projeto (3 sinais perdidos) | projeto |
| Várias telas: chamadas registradas no diário | `passo1s`, `instruir`, `handoff`, `marcarConflito`, `pedidoFalado`, `setFase` + mudanças de `cfg` | `METODOS_DIARIO` | projeto (lockstep determinístico) | projeto |
| Rede: servidor | porta 8080 (`PORTA`), interface 127.0.0.1 (`HOST`; 0.0.0.0 = rede local), chave `RADAR_CHAVE` obrigatória fora de 127.0.0.1; WebSocket em `/espelho`; marca `rede.json`; pasta privada opcional `RADAR_PRIVADO` (entrega `/privado/*.json`) | `tools/servidor_rede.ts`, `tools/servidor_rede_iniciar.ts` | projeto; protocolo WebSocket RFC 6455 (biblioteca `ws`, MIT) | projeto |
| Rede: implantação VPS | Caddy (HTTPS automático, proxy para 127.0.0.1:8080, cabeçalhos HSTS/nosniff/DENY; senha da página por `basic_auth` com hash bcrypt, usuário padrão `treino`, senha aleatória de 16 caracteres, `/espelho` fora do login), systemd com usuário `radar` e `ProtectSystem=strict`, chave em `/etc/radar-app-acc/ambiente` (600, fora do git); portas abertas 22/80/443 | `deploy/`, `docs/implantacao_vps.md`; variante com proxy de borda em Docker: container `radar-app-acc` (node:22-slim, usuário `node`, `cap_drop: ALL`, `no-new-privileges`), rede da borda, sem porta publicada (`deploy/instalar_borda.sh`) | projeto; caddyserver.com/docs; systemd.exec(5) | projeto |
| Rede: limites do servidor | mensagem ≤ 8 MiB; 40 conexões/sala; 5 s para entrar; ping 20 s; 5 chaves erradas/IP/min → bloqueio 60 s; fila > 16 MiB derruba cliente lento; sala `[A-Za-z0-9_-]{1,40}` | `LIMITES` em `tools/servidor_rede.ts` | projeto | projeto |
| Rede: reconexão | 1 s, dobrando até 15 s; fila offline ≤ 1000 mensagens; lacuna de sequência → diário inteiro | `RECONEXAO_MAX_MS` em `core/espelho_rede.ts`; `ReplicaEspelho` | projeto | projeto |
| Console agrupado | setores separados por " + "; passagem interna automática ao cruzar (`emS = 0`), registrada com `interno`; frequências acopladas "f1/f2" | `core/cenario.ts` `SEP_CONSOLE`, `setoresDoConsole`, `mesmoConsole`, `handoffAutomatico`, `estadoHandoff` | projeto (agrupamento de setores) | projeto |
| Agrupamentos prontos | TMA-SP 2000: completo, alimentação (S1+S2), cruzamentos (S1+S2+S3), finais (S4+S5), IFR sem VFR; setorizado: órgão completo, ACC-CW baixo/alto; AIP vigente: APP-SP completo, APP-SP baixos (09–12), APP-RJ completo, ACC-CW e ACC-BS na área | `ESPACOS[].agrupamentos` | projeto | a validar |
| Consoles humanos | console do instrutor + consoles das telas de setor abertas; os demais são automáticos | `cfg.consolesHumanos`, `automatico()` | projeto | projeto |

## 2. Rotas, fixos e plano de voo
| Parâmetro | Valor | Código | Fonte | Situação |
|---|---|---|---|---|
| Portões de chegada | 5 portões a 45 NM, −60° a +60° do eixo | `PORTOES_AZ` | ilustrativo | projeto |
| Entrada | cabeceira + 11.000 ft, 250 kt | `novaChegada` | típico de STAR; ilustrativo | projeto |
| IF / F8 | 15 NM a +4.800 ft, 180 kt / 8 NM a +2.500 ft, 160 kt | `rotaChegada` | rampa de 3° ≈ 318 ft/NM; velocidades ilustrativas | projeto |
| Portões de saída | 5 portões a 45 NM, −90° a +90° do rumo de decolagem | `SAIDAS_AZ`, `SID_NM.portao` | ilustrativo | projeto |
| Fixo de saída D | 8 NM, elevação + 5.000 ft | `SID_NM.fixoD`, `novaPartida` | ilustrativo | projeto |
| Início da partida | 2 NM, elevação + 1.500 ft, 180 kt | `SID_NM.inicio`, `novaPartida` | ilustrativo | projeto |
| Nível no portão S | FL170 (rumo magnético < 180°) / FL180 | `novaPartida` | regra semicircular (ICA 100-12; conferir edição vigente) | norma |
| Cruzeiro da partida | 120 NM; FL330/350/370 (rumo < 180°) ou FL340/360/380 | `SID_NM.fim`, `novaPartida` | regra semicircular (ICA 100-12; conferir edição vigente) | norma |
| Ponte aérea | FL150 (SP→RJ) / FL160 (RJ→SP) | `novaPonte` | regra semicircular pelo rumo magnético (ICA 100-12) | norma |
| Sobrevoos | raio 230 NM; leste FL330–390 ímpar, oeste FL340–380 par | `novoSobrevoo` | regra semicircular (ICA 100-12) | norma |
| Mistura padrão | 35% chegadas, 15% partidas, 10% ponte, 40% sobrevoos | `lotesPadrao` | projeto | projeto |
| Mistura de tipos padrão | A320 30, B738 25, E195 15, A321 10, AT76 8, B763 5, B77W 4, A332 2, C208 1 % | `TIPOS` | projeto | projeto |
| Prefixos de indicativo | SIM, TRN, EXR, CRX | `PREFIXOS` | fictícios (não conferidos no Doc 8585) | decisão |
| Códigos SSR | octal 4101–4777; reservados 7500/7600/7700 | `ssr()`, `SSR_RESERVADOS` | faixa do simulador; reservados: Anexo 10 Vol. IV | projeto / norma |

## 3. Desempenho e atmosfera
| Parâmetro | Valor | Código | Fonte | Situação |
|---|---|---|---|---|
| Atmosfera | ISA: T0 288,15 K, P0 101.325 Pa, ρ0 1,225 kg/m³, a0 340,294 m/s, −6,5 K/km até 11 km | `core/atmosfera.ts` | ISO 2533 / ICAO Doc 7488 | físico |
| Velocidades | IAS = CAS (sem erro de instrumento); TAS pela ISA; GS = TAS + vento longitudinal | `casParaTasKt`, `componenteCauda` | ISA | físico |
| Velocidade em cada tela | controlador: GS; pseudopiloto: IAS e Mach | `ui/painel.ts`, `ui/estacao_piloto.ts` | decisão do idealizador | decisão |
| Razão de curva (desempenho) | 25° de inclinação, máx. 3°/s | `INCLINACAO_PADRAO_GRAUS`, `RAZAO_CURVA_MAX_GRAUS_S` | Doc 8168 Vol. I; confirmado no Vol. II (7.ª ed., 2020, emendas 1–9), Parte I, Seç. 4, Cap. 3, 3.6.2 f) (mesmo texto da 5.ª ed., 2006): "25° or the bank angle giving a turn rate of 3° per second, whichever is the lesser" (PDFs anexados em 11/12/2026) | norma |
| Razão de curva (ATM002) | 3°/s até 14.000 ft, 1,5°/s acima | `razaoCurvaPadrao`; `cfg.curva` | ICEA, Manual do Aluno ATM002 (2021) | norma |
| Perfis por tipo | OpenAP WRAP (GPL-3.0), carregado à parte | `public/openap/wrap.json` | OpenAP | físico |
| Perfis genéricos | AT76 e C208 (estimados) | `GENERICOS` em `core/desempenho.ts` | estimado; conferir fichas dos fabricantes | projeto |
| Tipo sem dados | usa A320 (OpenAP), marcado estimado | `desempenho.perfil` | projeto | projeto |
| Espera — velocidade e perna | ≤ 14.000 ft 230 kt/60 s; ≤ FL200 240 kt/90 s; ≤ FL340 265 kt/90 s; acima M0,83/90 s | `ESPERA_FAIXAS`, `ESPERA_MACH_ACIMA` | Doc 8168 Vol. I (6ª ed., Amdt 11) — só fonte secundária (SKYbrary); 280 kt acima do FL340 não confirmado | norma |
| Velocidade instruída | alvo, limitada a VMO/MMO e à velocidade de aproximação do tipo | `limitarInstrucao` | desempenho do tipo | físico |
| Limite 250 kt abaixo do FL100 | avaliado pelo instrutor (exceção não conferida) | `docs/plano_de_voo.md` | ICA 100-12 | norma |
| Vento | uniforme na área, sem deriva lateral | `cfg.vento` | simplificação da Fase 1 | projeto |

## 4. Controle, alertas e handoff
| Parâmetro | Valor | Código | Fonte | Situação |
|---|---|---|---|---|
| Mínimo radar TMA / rota | 3 NM / 5 NM e 1.000 ft | `STCA_TMA`, `STCA_ROTA` | ICA 100-37 (v1.1 em vigor desde 26/11/2026; texto não lido) | norma |
| Horizonte do STCA | 120 s, passo 5 s | `horizontePrevisaoS`, `passoPrevisaoS` | valor de projeto, a validar | projeto |
| Esteira na aproximação | H→H 4, H→M 5, H→L 6, M→L 5 NM; J→H 6, J→M 7, J→L 8 NM | `ESTEIRA_NM` | Doc 4444 8.7.3.4 (J: não está no prompt principal; validar) | norma |
| Handoff automático | oferta 120 s antes do limite; aceite 8 s; transferência de comunicação 5 s; TWR a 6 NM | `CONFIG_HANDOFF_PADRAO` | valor de projeto; conferir cartas de acordo | projeto |
| Exercício A5 | 250 kt, 3°/s, passo 1 s, meia-largura do gate 5 NM, mínimo 5 NM, FL150 | `CONFIG_A5_PADRAO` | módulo §6; referência `tests/ref/rosa_ref.py` (congelada) | projeto |
| A5 — instruções por aeronave | ≤ 2 ideal; ≤ 3 aceitável; > 3 abaixo | `avaliarA5` | módulo §3 | projeto |

## 5. Pseudopiloto
| Parâmetro | Valor | Código | Fonte | Situação |
|---|---|---|---|---|
| Aeronaves por posição | 6; excedente na lista EXC | `AERONAVES_POR_PILOTO` | decisão do idealizador | decisão |
| Posições | 1 a 5 | `#nPP` | projeto | projeto |
| Estado publicado | 1 Hz; "sem conexão" após 3 s | `main.ts`, `ui/estacao_piloto.ts` | projeto | projeto |
| Canal | BroadcastChannel `radar-app-acc/pseudopiloto` | `CANAL` | mesma máquina; outra máquina exige WebSocket | projeto |
| Link "Abrir estação em outra aba" | na moldura do artefato: `URL_ARTEFATO` + `#pseudopiloto`; fora dela: `#pseudopiloto` | `ui/abas.ts` `urlAba` | o servidor de artefatos só passa um "#nome" simples ao location.hash; aba fora do claude.ai não alcança o canal (partição de armazenamento) | projeto |
| Posição na URL | `#pseudopiloto-p2` (aceita a forma antiga `#pseudopiloto?pos=P2`) | `ui/abas.ts` `posicaoDaUrl` | idem | projeto |
| Mensagens de outra tela de controlador no canal | ignoradas (só `ola`, `comando`, `falado` são tratadas) | `MestrePiloto.tratar` | correção: duas telas abertas geravam erro a cada segundo | projeto |
| Ligação no claude.ai | sala do artefato (capacidade `room`), tópicos `pp.mestre` (controlador → estações) e `pp.estacao` (estações → controlador); fora do claude.ai, BroadcastChannel | `ui/sala.ts` | contrato de execução dos artefatos 0.2.109, capacidade `room` (conferir versão vigente): abas do artefato não se encontram pelo BroadcastChannel | projeto |
| Tamanho de cada mensagem na sala | ≤ 3.800 bytes de JSON (estado grande vai em partes; só a parte 0 leva operador e posições) | `LIMITE_BYTES`, `dividir`, `Juntador` | contrato `room`: até 4 KiB por mensagem | projeto |
| Envio do estado pela sala | 1 vez por segundo, só se uma estação foi ouvida nos últimos 20 s | `JANELA_MS` | contrato `room`: "alguns por segundo"; nada persiste, então o estado vai inteiro a cada envio | projeto |
| "Olá" da estação | ao conectar e a cada 5 s | `BATIMENTO_MS` | mantém a tela do controlador publicando | projeto |
| Duas telas de controlador abertas | a estação fica com uma (a primeira ouvida; a da própria pessoa tem preferência) e endereça os comandos a ela; troca após 5 s de silêncio | `EscolhaMestre`, `SILENCIO_MS`, `ehParaMim` | evita comando executado em duas simulações | projeto |
| O que chega pela sala | validado e saneado (tipos, tamanhos, indicativo `[A-Za-z0-9]{1,12}`, posição `[A-Z0-9]{1,6}`) antes de usar | `lerDoMestre`, `lerParaOMestre` | contrato `room`: o que se ouve é dado de outra janela, nunca marcação nem instrução | projeto |
| Quem pode enviar na sala | tópicos só para o dono e editores do artefato (padrão do contrato); outra pessoa como pseudopiloto precisa de acesso de editor | declaração `room: {}` | contrato `room` | projeto |
| Situação da ligação | estação: no aviso "aguardando…"; controlador: linha abaixo de "Posições" | `Transporte.situacao`, `situacaoSala` | diagnóstico na própria tela | projeto |
| Frase do pedido do piloto | "<órgão>, <indicativo>, solicita nível <FL> / desvio <graus> graus à direita|esquerda / direto <fixo> / descida, <motivo>" | `pedidoFala` (`core/fala.ts`) | modelo de projeto; MCA 100-16 (conferir edição vigente) | a validar |
| Fixo falado | com algarismo: letra a letra (alfabeto fonético); sem: como palavra | `fixoFalado` (`core/fala.ts`) | Anexo 10 Vol. II (alfabeto); escolha de projeto | a validar |
| Números falados | algarismo por algarismo, "meia" para o 6 | `digitos` | uso corrente na fonia brasileira; MCA 100-16 (conferir) | a validar |
| Letras do indicativo | alfabeto fonético OACI | `indicativoFalado` | OACI Anexo 10, Vol. II | norma |
| Nome de chamada | APP-SP "Controle São Paulo", APP-RJ "Controle Rio", ACC-CW "Centro Curitiba", ACC-BS "Centro Brasília" | `CHAMADA` | ilustrativo; conferir na AIP | a validar |
| Voz | Web Speech API, `lang` pt-BR, velocidade 1,05 | `falar` (`ui/estacao_piloto.ts`) | projeto | projeto |
| Modo da estação | manual com console humano (pilota as da frequência); simulado sem console (só mostra o movimento automático; comando desligado) | `montarEstacao` | pedido do idealizador (10/12/2026) | decisão |
| Aeronaves no escopo | todas do cenário (`alvos`): posição 0,1 NM, FL, GS, proa verdadeira; até 300 | `montarEstado`, `MAX_ALVOS` | projeto; 300 = mesmo teto da lista (`MAX_ITENS`) | projeto |
| Alvos na sala | lista `[id, x, y, FL, GS, proa]` (40 % menos bytes que o objeto); validados (indicativo, ±2000 NM, FL 0–999, GS 0–2000, proa 0–360) | `AlvoFio`, `sanearAlvo` | contrato `room`: 4 KiB por mensagem | projeto |
| Rotação do escopo | norte magnético no alto (declinação do cenário, `declW`), como a tela do controlador | `EscopoPiloto` | mesma imagem para pseudopiloto e controlador | projeto |
| Rastro | 1 posição a cada 5 s, as 5 últimas | `RASTRO_S`, `RASTRO_N` | ≈ varredura de 4,5 s da tela do controlador; projeto | projeto |
| Linha de projeção | 1 min de voo (GS) | `PROJECAO_MIN` | padrão da tela do controlador (`projecaoMin: 1`) | projeto |
| Etiqueta (minha) | indicativo (+ EXC; caixa "cautela" se há pedido a falar) · FL ↑↓ FL autorizado · P proa (→ instruída) IAS | `linhasMarca` | projeto, a validar com os pseudopilotos | a validar |
| Etiqueta (demais) | indicativo (+ posição, se outra posição da frequência) · FL e GS/10 | `linhasMarca` | projeto | a validar |
| Escolha pelo mapa | clique na etiqueta ou a até 12 px do alvo; só as minhas são escolhidas, as outras explicam por quê | `aeronaveEm`, `escolher` | evita comando que a tela do controlador recusaria | projeto |
| Enquadramento | na primeira vez e quando a posição passa a ter aeronaves; mínimo 20 NM | `enquadrar` | projeto | projeto |

## 6. Demanda (VRA/SIROS)
| Parâmetro | Valor | Código | Fonte | Situação |
|---|---|---|---|---|
| Janela de pico | segunda-feira, 10–12 UTC | `OPCOES_DEMANDA_PADRAO` | decisão do idealizador | decisão |
| Uso do arquivo | só densidade e mistura; indicativos fictícios | `core/demanda.ts` | decisão do idealizador | decisão |
| Fuso do arquivo | escolha (UTC ou UTC−3) | `fusoH` | dicionário de dados da ANAC — não conferido | projeto |
| Aeronaves simultâneas | L = λ·W (taxa × tempo na rota) | `simultaneas` | Lei de Little (Little, 1961) | físico |
| Sobrevoos com demanda | 40% de n (não derivados do arquivo) | `lotesDemanda` | projeto | projeto |
| Tipos e esteira | tabela ICAO + IATA comuns | `TIPOS_CONHECIDOS` | ICAO Doc 8643 | norma |

## 7. Ficha eletrônica e avaliação
| Parâmetro | Valor | Código | Fonte | Situação |
|---|---|---|---|---|
| Escala N | N1 atingido, N2 parcial, N3 não atingido, NO não observado | `ESCALA_N` | ICEA ATM002 | norma |
| Regra dos N3 | 4 ou mais = objetivo não atingido (indicativo) | `avaliar` | ICEA ATM002, ex. 0044/0045 | norma |
| Limiares ATM002 | ver modelo `atm002-vetoracao` e `docs/atm002_atm015.md` §3.1 | `MODELOS` | ICEA ATM002 (2015/2021) | norma |
| Bloco básico: tela | alcance 60 NM, anéis 10 NM, norte magnético em cima | `BASICO.raioTelaNm`, `BASICO.aneisNm` | projeto | projeto |
| Bloco básico: histórico | 5 pontos a cada 30 s (velocidade e proa) | `BASICO.historicoS`, `BASICO.pontosHistorico` | projeto (o ATM002 estima pela tela do curso) | a validar |
| Bloco básico: vídeo-mapa (A4) | 6 fixos, 20 s de estudo; resultado só em NM (sem limiar no ATM002) | `BASICO.fixosMapa`, `BASICO.estudoMapaS` | módulo §3 A4 | a validar |
| Bloco básico: ETO 2–3 min | classificado N2 com aviso (faixa ausente no manual) | `nivelEto` | ICEA ATM002 (lacuna do manual) | a validar |
| Bloco básico: itens | gerador mulberry32 por semente; distância alterna ≤ 15 e > 15 NM; velocidade 140–480 kt; ETO 8–40 NM a 180–460 kt | `gerarItens` | projeto | projeto |
| Bloco básico: curva no A5 | N1 < 30° · N2 30–45° · N3 > 45° por instrução | `nivelCurva` | ICEA ATM002 | norma |
| Ficha PAELS: conceitos | O 4 · B 2 · R 1 · NS 0 · NA fora da conta | `ESCALA_OBR` (`training/fichas.ts`) | CIRCEA 100-51/2019, Anexo C — conferir edição vigente | norma |
| Ficha PAELS: rendimento | R = (4·No + 2·Nb + Nr) ÷ N + 6; N = itens avaliados (sem NA); arredondado a 2 casas | `rendimentoAnexoC` | CIRCEA 100-51/2019, Anexo C (fórmula conferida na página do PDF) — conferir edição vigente | norma |
| Ficha PAELS: NS em estágio | aviso "NC – Não Calculado" | `avaliar` (`obr.nc`), `ui/ficha_app.ts` | CIRCEA 100-51/2019, item 3.3.5 — conferir edição vigente | norma |
| Ficha PAELS: áreas e itens | 11 áreas (A–K), 48 itens | `ITENS_ANEXO_C` | CIRCEA 100-51/2019, Anexo C | norma |
| Ficha PAELS: item → competência CBTA | aproximação por área (ex.: H → separação e conflitos; K5 → trabalho em equipe) | `AREAS_ANEXO_C` | projeto; Doc 9868 3ª ed. | a validar |
| Ficha PAELS: finalidades | Estágio operacional · Avaliação operacional (PAELS) · Recheque/reciclagem · Instrução · Perfil | `FINALIDADES` (`ui/ficha_app.ts`) | projeto (cabeçalho "Finalidade" do Anexo C) | projeto |
| Desenho do exercício | AIP vigente sem complementos; equirretangular com cos(lat) do centro; margem 14 px; escala 10/20/50/100/200 NM (> 60 px); coluna à direita ≥ 1000 px (mín. 340 px ou 38%) | `ui/ficha_desenho.ts`, `ficha.html` | projeto | projeto |
| Escala A–E | A 7, B 6, C 5, D 1, E 0 | `ESCALA_AE` | ICEA, ficha da prática integrada ATM015 | norma |
| Pesos dos itens | 1 (editável) | `MODELOS` | anexos A–AA da Sistemática não lidos | projeto |
| Conceitos | Ótimo ≥ 90; Bom 80–90; Regular 70–80; Insuficiente < 70 | `conceito` | Sistemática ATM015 2022 (o PUD 2021 diverge) | norma |
| Itens CBTA | 10 unidades | `COMPETENCIAS`, `NOMES_COMPETENCIA` | ICAO Doc 9868, 3ª ed. (2020) | norma |
| Tipos de intervenção | correção, sugestão, assumiu a posição, boa prática | `TIPOS_INTERVENCAO` | módulo §5 (indicador principal) | projeto |
| Código de aluno/instrutor | 2–16 caracteres A–Z, 0–9, hífen; recusa 7 e 11 dígitos (SARAM, CPF) | `codigoValido` | regra F4 (dado pessoal em serviço separado) | decisão |
| Alvo de toque | ≥ 48 px | `ficha.html` | WCAG 2.2 SC 2.5.5 (44 px); Material Design (48 dp) | norma |

## 8. Cenários prontos (FO-01 a FO-06)

Geometria e horários são **escolhas de projeto** para criar a situação de treino (fictícios, Fase 1); as
métricas são evidência, não critério de reprovação.

| Parâmetro | Valor | Código | Fonte | Situação |
|---|---|---|---|---|
| Roteiros | FO-01 a FO-06, passos 1 a 3 (progressão do catálogo) | `ROTEIROS` (`core/roteiro.ts`) | catálogo de exercícios (Zagreb, EC CCC, FAA JO 3120.4) | projeto |
| Pontos de cruzamento | ACC-BS (0, 120), (−100, 170), (110, 90); ACC-CW (0, −60), (40, −120), (−40, −150), (100, −160); TMA-SP (−80, −50), (−115, −5), (−100, −40) NM | `P_ACC_BS`, `P_BS2`, `P_BS3`, `P_ACC_CW1`, `P_ACC_CW2`, `P_CW3`, `P_CW4`, `P_TSP1`–`P_TSP3` | ilustrativo | projeto |
| Semicircular nos itens `reta` | só no FL140 ou acima; abaixo, tráfego vetorado na TMA | `core/roteiro.ts` | ICA 100-12 (conferir edição vigente) + decisão de projeto | projeto |
| Pedidos do piloto (FO-06-3) | FL390 aos 300 s (2 voos); FL320 aos 360 s | `pedido` | projeto | projeto |
| Pedidos do piloto (FO-06-4) | FL390 aos 300 s; FL320 aos 360 s; desvio 20° D aos 300 s; direto aos 20 s; descida aos 200 s | `pedido` | projeto | projeto |
| Direto sem fixo no roteiro | fixo nomeado depois do próximo na rota (sem pista) | `pedidosPiloto` (`core/cenario.ts`) | projeto | projeto |
| Hora do conflito | FO-01: 360 s; FO-03: 300 s e 420 s depois da entrada | `emS` | projeto (tempo para detectar antes do STCA de 120 s) | projeto |
| Início do item `reta` | para trás do ponto com a TAS programada média (sem vento) | `novaReta` | aproximação de projeto | projeto |
| Fim do item `reta` | 80 NM depois do ponto | `depoisNm` | projeto | projeto |
| Excesso de chegadas (FO-05) | passo 1: 10 em 180 s; passo 2: 12 em 220 s, dois lados; passo 3: 8 SBSP + 8 SBGR em 4 min | `ROTEIROS` | projeto | projeto |
| Filas de chegada (FO-04) | 6 / 9 / 12 chegadas a cada 20–25 s, esteira H/M/L | `fila` | projeto | projeto |
| Menor separação | amostra de 1 s; pares com < 1.000 ft de diferença vertical | `acompanhar` | mínimo vertical 1.000 ft (ICA 100-37; conferir edição vigente) | norma |
| Milhas extras | voada − planejada na entrada; só de quem saiu | `metricasRoteiro` | definição de projeto | projeto |
| Espaçamento na cabeceira | intervalo entre pousos × GS do seguidor; exigido = `ESTEIRA_NM` ou 3 NM | `metricasRoteiro` | Doc 4444 8.7.3.4 (conferir edição vigente) | norma |
| Antecedência da marcação | 1º alerta STCA do par − hora do `CF` | `metricasRoteiro` | definição de projeto | projeto |
| Resposta a pedido do piloto | 1ª instrução aceita compatível, depois da fala − hora da fala | `metricasRoteiro` | definição de projeto | projeto |
| Atende desvio | proa do lado pedido, |Δ| ≥ graus/2 em relação à proa magnética na fala | `atenderPedidos` (`core/cenario.ts`) | definição de projeto | projeto |
| Atende descida | nível instruído < altitude na fala − 50 ft | `atenderPedidos` | definição de projeto | projeto |
| Atraso da fala | hora da fala − hora do pedido pronto (evidência do pseudopiloto) | `metricasRoteiro` | definição de projeto | projeto |
| Atualização das métricas no painel | 2 s | `montarSecaoRoteiro` | projeto | projeto |

## 9. Desempenho do software (medição)
| Parâmetro | Valor | Onde |
|---|---|---|
| Orçamento por quadro | 16,7 ms (60 fps) | `tests/bench_fps.mjs` |
| Referência de carga | 150 e 300 aeronaves | `tests/ref/bench_*.txt` |

## 10. Distribuição do tráfego e funções
| Parâmetro | Valor | Onde | Fonte | Tipo |
|---|---|---|---|---|
| Pesos por órgão | APP-SP 58.554; APP-RJ 24.844; ACC-BS 50.760; ACC-CW 30.745 (movimentos jan/2024) | `data/distribuicao_orgaos.json`, `DISTRIBUICAO` | CGNA, Relatório Comparativo de Tráfego Aéreo – Espaço Aéreo, jan/2024 (conferir edição vigente). Pesos relativos indicativos; FIR conta a FIR inteira, não só a área do simulador | dado público |
| Repartição de n aeronaves | maior resto (n=60 → 21/9/19/11) | `repartir` (`core/cenario.ts`) | método de projeto | projeto |
| Mistura nos APP | 0,58 chegada / 0,25 partida / 0,17 ponte aérea | `mistura_app` | estimativa de projeto | projeto |
| Aeródromos por APP | APP-SP: SBSP, SBGR, SBKP; APP-RJ: SBRJ, SBGL | `aerodromos` | AIP Brasil AD 2 (conferir edição vigente) | norma |
| Sobrevoo por ACC | ponto aleatório dentro dos setores do órgão, proa aleatória, ±150 NM, FL330–390 semicircular | `novoSobrevooOrgao` | regra semicircular: ICA 100-12 (conferir edição vigente); demais, projeto | projeto |
| Funções | Órgão primeiro, Função dentro dele: ATCO (console), Assistente, Coordenador, Supervisor, Chefe de Equipe; Órgão = Todos só com Instrutor (visão dos 4). Assistente e Coordenador não instruem (`ui/funcao.ts`). Os órgãos ficam em locais físicos diferentes; juntos aqui para o desenvolvimento | `CENARIOS` (`ui/painel.ts`) | definição de projeto | projeto |
| Visão por função | ATCO/Supervisor/Chefe veem só o mapa e o quadro do próprio órgão; Instrutor vê os 4 | `aplicarFuncao`, `orgaosMapa`, `orgaoDestaque` (`view2d/tela.ts`) | definição de projeto | projeto |
| Posições controle por órgão | ⌈ocupação / NRef⌉, entre 1 e o nº de setores; ocupação = demanda hora-pico × setores por voo × T / 3600 | `efetivoOrgao` (`core/efetivo.ts`) | MCA 100-26, Anexo IV, 2.1 (conferir edição vigente) | norma |
| Setores por órgão (teto de posições) | APP-SP 13; APP-RJ 7; ACC-BS 28; ACC-CW 18 (órgão inteiro, não só a área do simulador) | `setores_orgao` (`data/efetivo_orgaos.json`) | AIP ENR 2.1, A 23-2026 (conferir edição vigente): APP-SP 13 (confirmado pelo idealizador); setores 'F' contados no setor que os trabalha | norma/idealizador |
| NRef | T/CT se T ≤ 900 s; senão 900/CT + log₈₁₆₀(T − 840) × (18 − 900/CT), máx. 18 | `nref` | MCA 100-26, Anexo IV, 2.1 a e b (conferir edição vigente) | norma |
| CT por aeronave | APP 80 s; ACC 75 s | `data/efetivo_orgaos.json` | MCA 100-26, Anexo IV, 3.2 e 5.4 b — referência do CGNA (conferir edição vigente) | norma |
| T (permanência no setor) | APP 600 s; ACC 1.200 s | idem | estimativa do projeto — **trocar pelo estudo de capacidade do setor** | projeto |
| Setores atravessados por voo | APP 1,5; ACC 2,5 | idem | estimativa do projeto | projeto |
| Fator de hora-pico | 9 % do movimento diário (movimento mensal ÷ 31) | idem | estimativa do projeto — validar com dados horários do CGNA | projeto |
| Assistente | 1 por posição controle | idem | decisão do idealizador (09/12/2026); ICA 63-33 permite ativar só acima do NRef sem assistente | projeto |
| Coordenador | com 3+ posições controle; 1 a cada 5 | idem | ICA 63-33, 2.2.2.6.1 (conferir edição vigente); "1 a cada 5": modelo de escala APP, a conferir | norma/projeto |
| Supervisor | 1 com 3+ posições controle | idem | ICA 63-33, 2.2.2.7.1 (conferir edição vigente) | norma |
| Chefe de Equipe | 1 com 7+ posições operacionais | idem | ICA 63-33, 2.2.2.8.1 (conferir edição vigente) | norma |
| NPO | controle + assistente + coordenador; supervisor e chefe à parte | idem | ICA 63-33, 2.12.1 (conferir edição vigente) | norma |
| Jurisdição | prefixo do `setor_aip` antes de " SECT" | `desenharQuadro` | AIP ENR 2.1 (A 23-2026; conferir edição vigente) | norma |

## 11. Pessoal com fadiga (ICA 63-33; conferir edição vigente)
| Parâmetro | Valor | Onde | Fonte | Tipo |
|---|---|---|---|---|
| Composição no pico | controle + assistente por posição; supervisores = 1 por região no pico nos ACC (ACC-BS 3, ACC-CW 2); APPs não têm regiões (só setores): ⌈controles/5⌉; chefe com 7+ posições | `composicao` (`core/efetivo.ts`) | idealizador, 09/12/2026 ("13 × 2 + 3 supervisores"); chefe: ICA 63-33 2.2.2.8.1 | idealizador/norma |
| Posições no pico informadas | APP-SP 13 | `posicoes_pico_informadas` | idealizador | idealizador |
| Classe do órgão | APP: >400 mil = 1; >200 mil = 2; >90 mil = 3; senão 4. ACC: >400 mil = 1; >200 mil = 2; senão 3 (movimento anual ≈ jan/2024 × 12) | `classeOrgao` | ICA 63-33 2.3, Tab. 1 | norma |
| Rendição no turno | pessoas = ⌈(ctl+ass) × (ocupação máx + intervalo)/ocupação máx⌉; classes 1–2: 2 h + 30 min; 3–4: 3 h + 15 min; supervisor fora | `rendicao` | ICA 63-33 2.5.3.4.1 Tab. 4; 2.5.4.2.2 Tab. 6 | norma |
| PCRCC | 1h30–5h29 local | `fadiga.pcrcc` | ICA 63-33 2.5.1.6 | norma |
| Duração máx. do turno | classes 1–2: 10 h; 3–4: 12 h; com PCRCC 10 h | `verificarCiclo` | ICA 63-33 Tab. 2 | norma |
| Não trabalho após o turno | classes 1–2: 8 h; 3–4: 6 h; após turno com PCRCC: 24 h (passagem de serviço conta como trabalho) | idem | ICA 63-33 Tab. 5 | norma |
| Dias consecutivos | máx. 6; turno que vira o dia conta 2 dias; 48 h após o 6º | idem | ICA 63-33 2.5.3.2.2, 2.5.3.2.3, 2.5.4.1.3 | norma |
| Dias de não trabalho | ≥ 4 por mês | idem | ICA 63-33 2.5.4.4.1 | norma |
| Carga mensal máx. | 150 / 160 / 170 / 180 h (classes 1–4) | idem | ICA 63-33 Tab. 3 | norma |
| NMH, EB, EO | NMH = Σ(NPOT × DT) × 30; EB = NMH ÷ base (Tab. 10: 120/130/144/150 h); EO = ⌈EB × 1,23⌉ | `pessoalOrgao` | ICA 63-33 2.15.1, 2.16.1, Tab. 10, 2.17 NOTA 1 | norma |
| Efetivo com rendição | NMH com as pessoas na sala (posições + rendidores) | idem | extensão do projeto (mostra o custo da rendição; a ICA calcula pelo NPO) | projeto |
| Turnos | M 06–14, T 14–22, N 22–06, +15 min de passagem; madrugada com 30 % da demanda de pico | `turnos` | idealizador (09/12/2026, provisório); passagem e madrugada: estimativa do projeto | idealizador/projeto |
| Ciclo | M T N F F | `ciclo` | idealizador (09/12/2026, provisório); T M N viola a Tab. 5 com a passagem (7h45 < 8 h) | idealizador |

## 12. Contingências (core/contingencia.ts; detalhes em docs/contingencias.md)
| Parâmetro | Valor | Fonte |
|---|---|---|
| Catálogo | 10 situações (CT-EMG, CT-COM, CT-ILI, CT-DES, CT-CMB, CT-RDP, CT-RDT, CT-FRQ, CT-ENE, CT-GNS) | Doc 4444 cap. 8.8.3 e 15; ICA 100-37 — conferir edição vigente |
| Prazos de referência por ação | 15 a 180 s | escolha de projeto para medir; não são limites normativos |
| Procedimentos do órgão | `privado/contingencias.json` (fora do Git e do artefato) | MOP (confidencial) |
| Integridade da evidência | SHA-256 do registro | decisão de projeto |

## 13. Composição pelo MOP (10/12/2026)
| Parâmetro | Valor | Fonte |
|---|---|---|
| Setores APP-SP | 13 | AIP ENR 2.1 e idealizador (o MOP traz 14, com T14 = TMA-SP 2) |
| Coordenador | 1 por conjunto de 3 até 5 posições controle; só com 3 ou mais | MOP APP-SP 4.4.3; ICA 63-33 2.2.2.6.1 |
| Supervisor | só com 3 ou mais posições controle; no pico, mínimo de 2 na APP-SP, 1 por região nos ACC; fora do pico, 1 | MOP APP-SP 4.2.2 e 10.2.4 a; ICA 63-33 2.2.2.7.1 |
| Setores sem assistente | APP-SP: 3 (T9, T10, T11) | MOP APP-SP |
| Turnos APP-SP | M 05:30–13:45, T 13:30–21:15, N 21:00–05:45 (briefing de 15 min dentro do turno) | MOP APP-SP 10.3.1.1 |
| Turnos APP-RJ | M 06:00–13:35, T 13:20–20:45, P 21:35–06:15; ciclo M T P F F | MOP APP-RJ 2026 |
| Mínimo por período APP-SP | 33 / 33 / 11 ATCO | MOP APP-SP 10.2.3 (verificação "× mínimo do MOP") |
| Reforços (M2, M3, MR, T2–T4, TR) | ainda não modelados | — |
| Piso do MOP por turno | turno com demanda estimada abaixo do mínimo abre controles até a sala alcançá-lo (limite: total de setores); a tela mostra "+n pelo mínimo do MOP". APP-SP noite: 2 → 4 controles, sala 5 → 12, EO 154/191 → 170/210 | MOP APP-SP 2026/01 10.2.3 (11 ATCO no período N); conferir edição vigente |

## 14. Áreas do sistema (portal.html; data/areas.json; core/areas.ts)
| Área | Papéis que veem | Fonte |
|---|---|---|
| Operação | ATCO, Instrutor, Supervisor/Coordenador, Chefe de Equipe, Chefe, Admin | MCA 100-26 Anexo IV; MOP |
| Pessoal e escalas | Supervisor/Coordenador, Chefe de Equipe, Chefe, Admin | ICA 63-33; MOP 10.2–10.3 |
| Treinamento | ATCO, Instrutor, Supervisor/Coordenador, Chefe de Equipe, Chefe, Admin | ICA 100-18; Doc 9868; Doc 10056 |
| Contingências | ATCO, Instrutor, Supervisor/Coordenador, Chefe de Equipe, Chefe, Admin | Doc 4444 cap. 8.8.3 e 15; ICA 100-37; MOP cap. 7–8 |
| Segurança operacional | Supervisor/Coordenador, Chefe de Equipe, Chefe, Segurança operacional, Admin | ICA 63-47; MOP |
| Normas e documentos | todos | data/normas.json; MOP |
| Evidências e inspeções | Chefe de Equipe, Chefe, Segurança operacional, Admin | ICA 100-18; ICA 63-47; NSCA 10-2 |
| Indicadores (BI) | Supervisor/Coordenador, Chefe de Equipe, Chefe, Segurança operacional, Admin | decisão do idealizador |
| Administração | Admin | LGPD (Lei 13.709/2018) |
Cada item tem estado (pronto, parcial ou planejado) e link quando já existe. No artefato, o seletor de papel é só
demonstração; no servidor do órgão, o login aplica os papéis. Conferir edição vigente das fontes.

## 15. Layout do portal (gov.br DS)
| Parâmetro | Valor | Fonte |
|---|---|---|
| Design system | @govbr-ds/core 3.7.0, arquivo core-lite.min.css (402 kB; 53 kB comprimido), sem JavaScript do DS | Padrão Digital de Governo, https://www.gov.br/ds/ (licença MIT) |
| Componentes | br-header, br-skiplink, br-input (select nativo), br-message, br-card, br-tag, br-footer | gov.br DS |
| Fonte | Rawline 400, 600 e 700 em woff2, embutida em public/fonts/rawline | SIL OFL 1.1 (metadados da fonte; derivada da Raleway) |
| Estados | etiqueta com texto escrito, nunca só a cor (pronto verde, parcial amarelo, planejado cinza) | acessibilidade (WCAG 1.4.1) |
| Logotipo gov.br | não usado: é um protótipo, não um sistema oficial | decisão de projeto |
| Ficha (ficha.html) | CSS próprio em ui/ficha.css, importado depois do core-lite para prevalecer; botões em pílula, cartões com sombra, títulos peso 600; amarelo #ffcd07 com texto escuro (contraste) | gov.br DS (tokens de cor e tipografia) |
| Gestão (gestao.html; ui/gestao_app.ts) | páginas #pessoal (br-table da composição por turno e das verificações, br-message de situação) e #contingencias (br-card por contingência, ações com papel, ordem e prazo) | gov.br DS; dados de core/efetivo.ts e core/contingencia.ts |

## 16. Rótulos do mapa (declutter; view2d/rotulos.ts)
| Parâmetro | Valor | Fonte |
|---|---|---|
| Pode ocultar | nomes de setores, APP e ACC; faixa de níveis e frequência; ICAO dos aeródromos; números dos anéis | FAA AC 25-11A: tela poluída é excesso de símbolos e informação desnecessária à tarefa (conferir edição vigente) |
| Nunca oculta | alvos, etiquetas das aeronaves, contornos dos setores, pistas e eixo da final, indicador de norte, aviso de protótipo | FAA CAMI, cartas configuráveis: elementos mínimos não podem sair (rosap.ntl.bts.gov, dot 64926) |
| Só essencial | oculta os quatro de uma vez; o mesmo botão (Mostrar rótulos) volta à escolha anterior | decisão de projeto |
| Persistência | localStorage, chave radar.rotulos.v1; valor inválido volta a tudo visível | decisão de projeto |
| Medição | 60,3 quadros/s antes e depois (fundo em cache); ver tests/ref/bench_rotulos.txt | medido |

## 17. Point Merge das chegadas de SBGR (core/pms.ts)
Fonte operacional: AIC N 50/2024 (TMA-SP NEO; republica a AIC N 16/21; vigência 20 MAIO 2021), itens 4.2.1.1, 5.1 e 5.2 — conferir edição vigente.
Método: EUROCONTROL, *Point Merge Integration of Arrival Flows Enabling Extensive RNAV Application and Continuous Descent — OSED* (2010).

Geometria: a do PMS publicado (merge point SANPA), DERIVADA das cartas da AIP Brasil, AIRAC AMDT 2609A1 (03 SEP 26): STAR RNAV MOLLE 1A, VUNOX 1A, VUNOX 1C e SANPA 1A; IAC RNP Y RWY 10R — conferir edição vigente. As cartas não trazem coordenadas em texto. Cada ponto sai do encadeamento de rumo magnético e distância impressos nas cartas, a partir de BUXUK e VUNOX (ENR 4.4), com a VAR 22°W (2025) das cartas. Erro estimado ≤ 0,7 NM (fechamentos abaixo). **Não serve para navegação.** As cartas ficam fora do repositório.

Correção de 10/12/2026, apontada pelo idealizador: antes, o merge point ficava 25 NM a oeste de SBGR, no prolongamento do eixo da pista em uso, com arcos de 18 NM sobre a área de SBSP (geometria ilustrativa). Agora o SANPA fica a 14,5 NM e 342° verdadeiros do ARP de SBGR, com os arcos ao norte dele, a ≥ 25,9 NM de SBSP.

### 17.1 Parâmetros
| Parâmetro | Valor | Fonte |
|---|---|---|
| Aeródromo | SBGR | AIC N 50/2024, 4.2.1.1: o setor T6 sequencia as chegadas de SBGR com Point Merge |
| Variação magnética | 22°W (rumo verdadeiro = magnético − 22°) | VAR 22°W 2025 impressa nas cartas; conferir edição vigente |
| Âncoras | BUXUK 23°45′50″S 047°48′57″W; VUNOX 22°19′04″S 046°12′48″W; ZARES 22°45′59″S 047°57′17″W (só para conferir) | AIP Brasil, ENR 4.4 (A 21-2026); conferir edição vigente |
| Cálculo | problema direto na esfera de raio médio (3.440,065 NM); depois, a projeção do simulador (PROJ_CRCEA_SE) | decisão de projeto |
| Merge point (GRM1 = SANPA) | GR262 + 232°M 29,4 NM; 230 kt. Janelas publicadas: 8.000 ft–FL090 (fluxo externo) e FL090–FL100 (interno); o simulador usa o centro, 8.500 e 9.500 ft (1.000 ft entre fluxos) | SANPA 1A, MOLLE 1A, VUNOX 1C; AIC 5.2.2; centro da janela = decisão de projeto |
| Arco externo (A) | 6 pontos, FL140, 250 kt, voado de oeste para leste; raio medido 25,6–25,9 NM (publicado 25,8) | MOLLE 1A; AIC 5.2.2 |
| Arco interno (B) | 6 pontos, FL150, 250 kt, voado de leste para oeste; raio medido 22,7–22,9 NM (publicado 22,8) | VUNOX 1C e 1A; AIC 5.2.2 |
| Entrada do fluxo oeste | a chegada aparece em GRW1 (MOLLE) a FL190 e 250 kt; GR249 FL190; GR076 FL160; GR077 FL140 e 250 kt | MOLLE 1A. FL190 em MOLLE = decisão de projeto: fica entre FL230 (GR072) e FL190 (GR249), abaixo do teto da TMA-SP (FL195) |
| Entrada do fluxo norte | a chegada aparece em GRN1 (GR259) a FL180 e 250 kt; GR262 FL160 | VUNOX 1C; 250 kt na entrada = decisão de projeto, como nos portões |
| Depois do merge point (pistas 10) | GR283 8.000 ft → LOMEN (IAF) 6.000 ft e 180 kt → fixo de 8 NM → cabeceira, sem o IF de 15 NM | MOLLE 1A, VUNOX 1A, IAC RNP Y RWY 10R; 180 kt = decisão de projeto, como no IF |
| Depois do merge point (pistas 28) | GR253 8.000 ft → GR254 7.000 ft → UTKUG (IAF) 6.000 ft e 180 kt → 8 NM → cabeceira | VUNOX 1C; GR253 e GR254 sem altitude publicada: 8.000 e 7.000 ft = decisão de projeto |
| Fluxo de cada chegada | lado do portão sorteado: −60° e −30° → fluxo oeste (A); +30° e +60° → fluxo norte (B); o do eixo (0°) vai a um dos lados. Metade para cada arco | decisão de projeto; o rateio real não é publicado |
| Fechamentos | SANPA pela SANPA 1A × pelo fim de cada arco: 0,17 NM; MOLLE por BUXUK × por ZARES: 0,64 NM; LOMEN + 146°M 5,4 NM (LOMEN → GR202 → LUTPO, IAC RNP Y RWY 10R) cai a 0,10 NM do prolongamento da 10R, a 7,8 NM da cabeceira | medido (tests/pms.test.ts) |
| Instrução | "D GRM1" (direto ao merge point) encurta; sem instrução, a aeronave voa o arco todo e segue ao merge point | AIC N 50/2024, 5.1.3 e 5.2.1 |
| Sequenciador automático | só em setor sem humano: autoriza a que entrou primeiro na perna quando a última autorizada está ≥ 7 NM mais perto do merge point | valor de projeto; não é critério de avaliação |
| Aeronave vetorada ou em espera | sai do sequenciamento automático | decisão de projeto |
| Chave | painel "Point Merge SBGR" (padrão ligado); vale para as chegadas geradas depois | decisão de projeto |
| Medição | ver tests/ref/bench_pms.txt | medido |
| Desenho na tela | entradas, pernas publicadas do fim dos arcos ao merge point e trecho até o IAF da pista em uso: traço contínuo de 1 px; arcos tracejados de 2 px. Nomes sempre: merge point, pontas dos arcos, início das entradas e IAF; os demais com os rótulos de aeródromos; GRM1 em negrito | decisão de projeto |
| Cor (Tema.procedimento) | sala iluminada #6e1a52 (3,9:1); STARS #ff6ad5 (8,3:1); SAGITARIO #ffa6e0 (4,6:1). Antes usava a cor do mapa: 1,54:1, 2,54:1 e 2,21:1 | WCAG 2.1, 1.4.11 (≥ 3:1 para elementos gráficos; conferir edição vigente); medido com razaoContraste |

### 17.2 Correspondência dos nomes
Nomes sintéticos (com dígito), como os demais fixos: STAR reais com designadores ficam para a Fase 2 (decisão do idealizador, 08/12/2026).

| Simulador | Designador real (carta) | Papel |
|---|---|---|
| GRW1–GRW4 | MOLLE, GR249, GR076, GR077 | entrada do fluxo oeste |
| GRA1–GRA6 | GR252, GR272, GR273, GR274, GR276, GR277 | arco externo |
| GRN1–GRN2 | GR259, GR262 | entrada do fluxo norte |
| GRB1–GRB6 | GR263, GR264, GR266, GR267, GR268, GR271 | arco interno |
| GRM1 | SANPA | merge point |
| GR10A–GR10B | GR283, LOMEN (IAF) | depois do merge point, pistas 10 |
| GR28A–GR28C | GR253, GR254, UTKUG (IAF) | depois do merge point, pistas 28 |

## 18. Painel do supervisor, F1 (core/supervisor.ts; ui/supervisor_ui.ts; detalhes em docs/supervisor_f1.md)
Tudo é evidência para o supervisor decidir: nenhuma ação automática, nada de aprovação ou reprovação.

| Parâmetro | Valor | Fonte | Onde |
|---|---|---|---|
| NRef/NPico por T | Tab. 17 (ACC), 18 (APP), 19 (APP finais), transcritas | MCA 100-26 (2025), Anexo IV — conferir no PDF e na edição vigente; valores declarados do órgão prevalecem | `data/capacidade_setor.json`, `capacidadePorT` |
| T por tipo de setor | APP 10 min → 8/9; ACC 20 min → 15/19 | projeto (`data/efetivo_orgaos.json`), a substituir pelo T ou valor declarado de cada setor | `capacidadeSetor` |
| Setores finais de APP | nenhum (lista vazia) | a informar pelo órgão | `SETORES_FINAIS` |
| Capacidade de agrupamento | menor NRef e menor NPico dos setores | MCA 100-26, Anexo IV, NOTA ao 3.3.1 | `capacidadeConsole` |
| Tempo máximo entre NRef e NPico | 19 min em 1 h | MCA 100-26 | `PARAM_SUPERVISOR.duracaoNPicoMin` |
| Vermelho | carga agora > NRef | definição do idealizador (10/12/2026) | `nivelAlerta` |
| Amarelo | agora ≥ NRef − 1, ou previsão > NRef no horizonte | projeto (margem) | `PARAM_SUPERVISOR.margemAmarelo` = 1 |
| Horizonte da previsão | 20 min, de minuto em minuto | projeto | `PARAM_SUPERVISOR.horizonteMin` |
| Previsão refeita | a cada 15 s de simulação | projeto (custo: `tests/ref/bench_supervisor.txt`) | `PREVISAO_CADA_S` |
| Saturação (SAT) | acima do NPico, ou acima do NRef com mais de 19 min acima dele na hora | MCA 100-26 (XXIX, XXXV) | `MonitorCarga.avaliar` |
| Minutos acima do NRef | amostra de 1 min, janela de 1 h, por console | MCA 100-26 (contagem da hora) | `MonitorCarga` |
| Setor a abrir | maior soma (agora + máxima prevista); empate pelo nome | projeto | `MonitorCarga.avaliar` |
| Configuração inicial | console do aluno como está; um console por órgão para o resto | projeto | `ConfiguracaoSetores` |
| Abrir e fechar | só setores do mesmo órgão; console do aluno travado | ICA 100-22 (2023), 5.2.1.5 a 5.2.1.8 | `ConfiguracaoSetores` |
| Códigos do LRO | 24 códigos (ABS, AGS, AGR, DGR, AVN, PAB, CIE, PRC, SPR, VRM, SAT, NRM, ATF, PSV, OCT, RAD, ADS, VHF, RED, CON, FPL, MET, RTN, CNF) | lista de projeto, a validar; modelo do órgão prevalece | `CODIGOS_LRO` |
| Operador | código da escala: 2 a 6 letras e algarismos, com algarismo (um nome não passa) | regra F4 do projeto | `OPERADOR_OK` |
| LRO automático | VRM ao entrar no vermelho; SAT ao entrar em saturação; NRM após 60 s até o NRef; console que fica ao abrir um setor herda o alerta | projeto (histerese) | `AlertasLRO` (`confirmaS` = 60) |
| LRO por órgão | cada registro leva o órgão do local; supervisor e chefe veem e exportam o do seu órgão, o instrutor os 4; local = o órgão inteiro ou um setor dele | ICA 63-33 (2023), 1.3.43 (o livro é dos órgãos ATC) | `LRO.doOrgao`, `orgaoDoLocal` |
| CSV do LRO | separador ";", UTF-8 com BOM; T+, órgão, código, descrição, local, operador, origem; arquivo `lro_<órgão>_<data>.csv` | projeto (Excel pt-BR) | `LRO.csv` |
| Registros na tela | últimos 10 (o CSV leva todos) | projeto | `LRO_NA_TELA` |
| Desempenho medido | avaliação 0,05 ms/s; previsão 1,3 ms (60 anv) a 6,1 ms (300 anv) a cada 15 s | medição | `tests/ref/bench_supervisor.txt` |

F1b, funções do órgão (Coordenador e Assistente; na F1b o Chefe de Equipe tinha as ações do Supervisor; a F1c, na tabela seguinte, mudou o chefe, as regiões e o LRO dos avisos):

| Parâmetro | Valor | Fonte | Onde |
|---|---|---|---|
| Posições por coordenador | 3 a 5 posições de controle ativas; abaixo de 3, nenhum coordenador previsto (na F1c, base de `REGRA_COORD_MOP` do APP-SP e de `REGRA_GENERICA`) | MOP do APP-SP, 4.4.3 (documento do órgão, fora do repositório) | `POSICOES_POR_COORDENADOR` |
| Regiões de coordenação | até 5 posições: o órgão inteiro; acima, ⌈n/5⌉ regiões em fatias contíguas de azimute (centro do console visto do centro do órgão), equilibradas, cortadas no maior vazio angular; nome pela direção média (8 rumos), numerado se repetir | projeto (as regiões do órgão não vão para o repositório); na F1c, o mesmo corte sobre os setores dá as regiões genéricas | `regioesCoordenacao`, `centroide` |
| Centro do setor | centroide dos anéis dos volumes do setor, pesado pela área (sem área: média dos vértices) | projeto (geometria) | `centroide` |
| Posição do coordenador quando a coordenação muda | a de mesmo nome; se sumiu, a que mais divide setores com a anterior | projeto | `escolherPosicao` (`ui/supervisor_ui.ts`) |
| Avisos e propostas | aviso de NRef (assistente ou coordenador) → "ciente"; proposta de abrir setor → "aprovar" (abre e registra ABS com o código de quem aprovou) ou "recusar"; um pendente por console e tipo; pendente de console que sumiu → "superado" | MOP do APP-RJ (atribuições do assistente e do coordenador); ICA 100-22, 5.2.1.5 a 5.2.1.8 (decisão do supervisor) | `CaixaAvisos` |
| Avisos no LRO | F1b: não entravam. F1c: entram (AVN, PAB, CIE, PRC, SPR; tabela seguinte); continuam também no log da simulação, tipo sistema | resposta do idealizador (11/12/2026) | `ui/supervisor_ui.ts` |
| AGR / DGR | F1b: automáticos pelo número de regiões (`RegioesLRO`, removido). F1c: pela decisão do supervisor, com as regiões no local | MOP do APP-SP, 4.4.4 ("o agrupamento de regiões de coordenação sempre deverá constar em LRO") | `LRO.registrarCoordenacao` |
| Tráfego relacionado | primeira troca dentro ↔ fora do console de cada aeronave em 20 min, pela previsão por aeronave; troca entre setores do mesmo console não conta | MOP do APP-RJ (o assistente mantém atualizadas as informações do tráfego relacionado); projeto | `transicoesConsole`, `Simulacao.previsaoDonos` |
| Lista de tráfego na tela | 8 entradas e 8 saídas (o resto em "+N") | projeto | `TRAFEGO_NA_TELA` |
| Respondidos à vista | os 3 últimos (os pendentes, todos) | projeto | `RESPONDIDOS_NA_TELA` |
| Código padrão por função | SUP1, CH1, IN1, CO1, AS1; cada função guarda o que foi digitado | projeto (regra F4: só código) | `FUNCOES` (`ui/supervisor_ui.ts`) |
| Sem instrução | Assistente, Coordenador e (F1c) Chefe de Equipe: linha de comando desligada; painel da aeronave e menu de alterações recusam com a mensagem da função | MOP do APP-RJ (atribuições: coordenam e informam); resposta do idealizador (11/12/2026: o supervisor pode ser instrutor, o chefe em geral não) | `FUNCOES_SEM_INSTRUCAO`, `semInstrucao`, `msgSemInstrucao` (`ui/funcao.ts`) |
| Assistente sem controle | o console escolhido fica em destaque (e caixas de handoff dele), mas `cfg.operador` fica vazio: as aeronaves seguem no automático | projeto | `ui/painel.ts` |
| Desempenho medido | tick no navegador 0,10 a 0,20 ms por função; tráfego relacionado 0,02 ms (60 anv) a 0,09 ms (300 anv); regiões 0,9 ms na 1ª vez, depois 0,01 ms | medição | `tests/ref/bench_supervisor.txt` |

F1c, Chefe de Equipe, LRO e coordenação pelo MOP de cada órgão (detalhes em docs/supervisor_f1.md, seção 9):

| Parâmetro | Valor | Fonte | Onde |
|---|---|---|---|
| Códigos de ação | AGR, DGR, AVN, PAB, CIE, PRC, SPR, CNF: só pelos botões, fora do registro manual | projeto | `CODIGOS_DE_ACAO` |
| Origem do registro | sistema, supervisor, chefe de equipe, instrutor, coordenador, assistente (coluna "origem" do CSV e da tabela) | MOP do APP-SP, 4.1.2 g (o chefe registra em campo próprio) | `Origem`, `RegistroLRO.origem` |
| Conferência do LRO | CNF com o código do chefe; conta os registros desde a última CNF do órgão; sem nada novo, recusa; ✓ nos conferidos (a própria CNF sem ✓) | MOP do APP-SP, 4.1.2 g e 4.2.3 f | `LRO.conferir`, `LRO.ultimaConferencia` |
| Quem decide | Supervisor e Instrutor (abrir e fechar, responder, agrupar a coordenação); Chefe de Equipe só acompanha e confere | resposta do idealizador (11/12/2026) | `DECIDE`, `GESTAO` (`ui/supervisor_ui.ts`) |
| Regra do APP-SP | 1 coordenador para cada 3 a 5 posições de controle ativas | MOP do APP-SP 2026/01, 4.4.3 | `REGRA_COORD_MOP` |
| Regra do APP-RJ | acima de 6 posições ativas: Coordenador Chegada e Coordenador Saída (divisão funcional) | MOP do APP-RJ 2026/01, 6.4.7 | `REGRA_COORD_MOP` |
| Regra sem MOP | a proporção do APP-SP, como referência | projeto, a validar | `REGRA_GENERICA` |
| Faixa de coordenadores | proporção: de ⌈n/max⌉ a ⌊n/min⌋, entre 1 e o número de regiões (abaixo de min: 1); limiar: 2 acima, 1 abaixo, 1 a 2 no limiar | MOP (as regras acima); no limiar, o MOP não diz: decisão do idealizador (11/12/2026), as duas formas | `faixaCoordenadores`, `txtFaixa` |
| Regiões genéricas | setores do órgão em fatias por azimute, uma para cada até 5 setores; fixas | projeto | `regioesGenericas` |
| Escolha da coordenação | arquivo privado que confere com o espaço aéreo; senão a do MOP público (APP-RJ); senão a genérica | resposta do idealizador (11/12/2026) | `coordenacaoDoOrgao` |
| Coordenação inicial | o mínimo da faixa para a configuração de então, juntando as posições com menos consoles; depois só pelo supervisor | projeto | `ConfigCoordenacao` |
| Recomendação | abaixo da faixa: desagrupar; acima: agrupar (APP-RJ: "pode agrupar"); com a fonte da regra | MOP (as regras acima) | `ConfigCoordenacao.avaliar` |
| Arquivo privado | JSON `{ "orgaos": [ { "orgao", "fonte", "regioes": [ { "nome", "setores" } ], "funcional"?, "regra"? } ] }`; recusado inteiro se a forma não confere | projeto (regiões do MOP fora do repositório) | `lerArquivoCoordenacao`, `conferePrivado` |
| Limites do arquivo privado | 20 órgãos, 12 regiões por órgão, 60 setores por região, 200 kB; nome de região até 30 caracteres; fonte até 120 | projeto | `LIMITES_PRIVADO` |
| Arquivo pelo servidor | `GET /privado/<nome>.json` só com `RADAR_PRIVADO` definido; só `.json` da pasta, sem subir de pasta; `Cache-Control: no-store`; senão 404 | projeto (docs/implantacao_vps.md, 7a) | `tools/servidor_rede.ts` (`OpcoesServidor.privado`) |
| Desempenho medido | tick no navegador 0,045 a 0,087 ms por função, igual ao de antes da F1c dentro do ruído | medição | `tests/ref/bench_supervisor.txt` |

