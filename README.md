# radar-app-acc — Radar APP/ACC (CRCEA-SE)

Simulador/visualizador radar APP/ACC (2D STARS + 3D) com módulo de treino e avaliação ATCO. Vite + TypeScript.
Especificação: `docs/prompt_principal.md` (principal) e `docs/modulo_avaliacao_atco.md` (anexo).
Idealização, concepção operacional, requisitos e validação crítica: Gilmar Gueiros da Silva.

> O sistema produz **evidência**. Não decide habilitação; a decisão segue a ICA 100-18 e a cadeia de comando.

## Estrutura
| Pasta | Conteúdo |
|---|---|
| `core/` | motor único do radar, sem dependência de desenho: geo, projection, sim, airspace, alerts, events, etiqueta, cenario, atmosfera, desempenho |
| `data/` | `normas.json` (fontes, rótulo "conferir edição vigente"), espaço aéreo, aeródromos |
| `view2d/` | tela 2D estilo STARS em Canvas 2D (`docs/view2d.md`) |
| `ui/` | painel: posição, tema/contraste, instruções, alertas, linha do tempo |
| `view3d/` | cena 3D (F2, pendente) |
| `training/` | anexo: exercícios sobre o mesmo motor (`a5_rosa.ts`, catálogo de 24 tipos) |
| `assessment/` | anexo: avaliação e painel de desempenho (`a5_avaliacao.ts`) |
| `tests/` | testes Vitest; `tests/ref/` guarda a referência oficial e as medições |
| `public/openap/` | dados de desempenho do OpenAP (GPL-3.0), servidos à parte do pacote |
| `docs/` | documentação por exercício |

## Por que um só repositório
Os exercícios rodam no mesmo motor do radar (vetoração, STCA, esteira, telas 2D/3D). Separar duplicaria o motor
e os dois divergiriam: é o mesmo princípio de fonte única do 2D e do 3D.
**Separação prevista na F4:** os dados de desempenho dos estagiários vão para um serviço à parte, com acesso por
papel. O código continua aqui; o simulador pode ser aberto, as notas não.

## Instalação e uso
Requisitos: Node 22+, Python 3 (só para a referência).
```
npm install
npm test        # testes de aceite
npm run dev     # servidor Vite
npm run build   # checagem de tipos + build (dist/)
npm run servidor  # telas de setor em rede (após o build; ver docs/varias_telas.md)
npm run bench:fps -- 150 15   # fps da tela 2D (indicativo; usa o Playwright do ambiente)
npm run bench:core -- 150     # tick do núcleo
```

## Estado (07/12/2026)
- F1 parcial: motor do A5 + teste de aceite (16/16 dentro de ±0,3 NM; gate 16/16 exato). Ver `docs/A5_rosa_dos_ventos.md`.
- Catálogo de 24 tipos de exercício (formar, perfil, reciclar): `docs/catalogo_exercicios.md`.
- Aeródromos (9, inclusive SBBR do curso ATM 015) da AISWEB com verificação geométrica: `docs/aerodromos.md`.
- F1 núcleo pronto (sim, airspace, alerts, events, projection; 44 testes): `docs/nucleo.md`.
- F1 tela 2D pronta (etiqueta, rastro, projeção, varredura, zoom/pan, anéis, régua, seleção, filtro por console, temas com contraste, tráfego fictício, instruções, linha do tempo); 61 fps com 150 aeronaves (indicativo): `docs/view2d.md`. **F1 fechada.**
- Tema "Sala iluminada" padrão + caixas de estado com piscar a 2 Hz (`docs/view2d.md`).
- Desempenho: ISA, CAS/TAS/Mach, vento e perfis OpenAP no cenário (`docs/desempenho.md`). Dados do OpenAP (GPL-3.0) em `public/openap/`, carregados à parte, fora do pacote.
- Handoff e transferência de comunicações (operador × setores automáticos, atalhos A/H/T, evidência de limite sem handoff): `docs/handoff.md`.
- Plano de voo, comandos por texto (`SIM110 P270D N150 V250`), espera, direto, SSR, XFL, troca de pista e strips do console: `docs/plano_de_voo.md`.
- Estação do pseudopiloto (6 aeronaves por posição, outra aba ou na mesma página) e razão de curva por exercício: `docs/pseudopiloto.md`.
- Cursos ICEA ATM002/ATM015 atualizados para as normas vigentes, critérios e mapa CBTA: `docs/atm002_atm015.md`.
- **Manual técnico — catálogo de todos os parâmetros** (valor, código, fonte, situação): `docs/manual_tecnico.md`.
- Fichas eletrônicas de acompanhamento e avaliação para tablet (`ficha.html`): `docs/fichas_eletronicas.md`.
- Cenários prontos FO-01 a FO-06, passos 1 a 3 da progressão (FO-06 com passo 4: pedidos de nível, desvio, direto e descida) (tráfego fixo que cria a situação de treino, métricas no painel e na ficha): `docs/cenarios_prontos.md`.
- Ocorrências ACAS (TA/RA): registro automático, classificação preliminar (ICA 81-4; categorias OACI), gravação radar e fonia transcrita, revisualização em `revisualizacao.html`; exercícios FO-17 (TA, RA com resposta do piloto, desvio de nível, apuração): `docs/ocorrencias_acas.md`.
- Painel técnico em janela separada (botão no cabeçalho): radar em tela cheia numa janela, dados técnicos em outra: `docs/varias_telas.md`.
- Espaço "Setorizado": APP-SP, ACC-CW e ACC-BS por setor, com frequências fictícias: `docs/setorizacao_frequencias.md`.
- Espaço "AIP vigente": setores reais da AIP ENR 2.1 (A 23-2026) para APP-SP, APP-RJ, ACC-CW e ACC-BS: `docs/setorizacao_aip.md`.
- Várias telas: cada setor de ACC/APP em outra janela/monitor ou, com `npm run servidor`, em outro computador da rede (réplica da tela do instrutor): `docs/varias_telas.md`.
- Console com vários setores (APP-SP 2000: 6 setores; console único, alimentação, cruzamentos, finais ou o seu agrupamento): `docs/consoles_agrupados.md`.
- Bloco básico ATM002 (proa, distância, rumo, velocidade, ETO, vídeo-mapa e rosa dos ventos, com N1/N2/N3 e evidência para a ficha): `basico.html`, `docs/bloco_basico_atm002.md`.
- Publicar em VPS (HTTPS com Caddy, serviço systemd, chave fora do git): `docs/implantacao_vps.md` e `deploy/`.
- Tela com norte magnético no alto (gira 22°W; opção de norte verdadeiro): `docs/view2d.md`.
- Botão direito na aeronave abre o menu de alterações; clicar de novo na etiqueta da selecionada gira a posição dela; o menu abre fora do tráfego e pode ser arrastado (régua: Shift+arrastar): `docs/view2d.md`.
- Variante de espaço aéreo "TMA-SP anos 2000" com setores S1–S5 e VFR (reconstrução ilustrativa, a validar com a carta da época): `docs/variante_tma_sp_2000.md`.
- Partidas por SID ilustrativa (fixos `D`/`S`, níveis pela regra semicircular): `docs/plano_de_voo.md` §1.1.
- Declinação magnética 22° W: proas instruídas e exibidas em graus magnéticos (`docs/plano_de_voo.md`).
- Demanda pelo VRA/SIROS da ANAC (densidade e mistura, indicativos fictícios): `docs/demanda.md`.
- Grade de voos programados SIROS/ANAC por dia e hora local/UTC, com indicativos reais: `docs/grade_siros.md`.
- Proposta: tráfego a partir da HOTRAN/SIROS, exercícios básicos e comandos do pseudopiloto: `docs/trafego_real_exercicios_pseudopiloto.md` (decisões na seção 1.4).
- Estudo de tela para sala iluminada, handoff, plano de voo, desempenho (BADA/OpenAP) e lado piloto: `docs/estudo_ihm_desempenho_pseudopiloto.md` (decisões pendentes na seção 5).
- Pendente: F2 (3D), núcleo de dados do anexo, A1–A4.
