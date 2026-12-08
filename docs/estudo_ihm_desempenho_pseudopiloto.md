# Estudo: tela para sala iluminada, handoff, plano de voo, desempenho real (BADA) e lado piloto

Data: 07/12/2026. Pedido do idealizador (Gilmar Gueiros da Silva): fundo e cores para ambiente iluminado,
foco e atenção, fases de transferência/handoff, comandos de mudança de plano de voo, características e
desempenho real das aeronaves (BADA), lado controlador e lado piloto (pseudopiloto humano, como no DECEA,
ou IA atuando como piloto).

**Como ler.** Cada item traz a fonte entre colchetes; a lista está no fim. O que é **inferência** (minha
proposta, sem fonte direta) está marcado assim. **[sec.]** = li só resumo/abstract, não o texto integral.

**Limites da pesquisa.** Os créditos diários do Firecrawl acabaram no início; o restante foi lido direto
das fontes (faa.gov, eurocontrol.int, GitHub, PyPI). A rede da sessão bloqueou arXiv, MDPI, DTIC,
SKYbrary, w3.org e publicacoes.decea.mil.br (403). Itens não lidos estão listados na seção 7.

---

## 1. Fundo e cores para sala iluminada

### 1.1 O que as fontes dizem

| Achado | Fonte |
|---|---|
| Luz ambiente forte "lava" as cores e a codificação por cor perde efeito; fora do eixo, a tela plana perde contraste | Xing 2006 [C1] |
| A paleta padrão da FAA foi feita para sala sem janela (40 lux na tela). Para uso diurno, "um fundo cinza ou branco seria necessário … para combater reflexos", reajustando luminâncias para manter 3:1 | Gildea et al. 2018 [C3], p. 27 |
| EUROCONTROL, torre (ambiente claro): fundo cinza RGB 155,155,155 (#9B9B9B) com texto preto; texto padrão das faixas de estado também preto | ITWP 2020 [C6], p. 56 |
| EUROCONTROL, HMI de referência en-route (ODID IV): mapa em cinza médio, rótulo assumido preto | EEC Report 292 [C5], §4.5.2, §4.6.2.4 |
| Polaridade positiva (escuro sobre claro) melhora a leitura com qualquer iluminação; vantagem maior em fonte pequena (pupila contraída) | Buchner & Baumgartner 2007; Piepenbrock et al. 2014 [C8] [sec.] |
| Pior legibilidade: texto claro em fundo escuro com sala escura | Dobres et al. 2017 [C9] [sec.] |
| **Contraponto:** o padrão terminal da FAA manda "fundo preto" — mas para a sala operacional escura, e manda testar as cores no ambiente de uso | FAA JO 7210.3, §3-9-1 [C4] |

**Conclusão:** em sala iluminada (aula, simulação), o fundo deve ser **cinza claro/médio com texto
escuro**, não preto. O fundo preto do STARS continua útil como opção, para quem vai operar o sistema real
em sala escura.

### 1.2 Números de projeto (com fonte)

| Regra | Valor | Fonte |
|---|---|---|
| Contraste objeto × fundo | ≥ 3:1 (Lmax:Lmin) | FAA HF-STD-010, citado em [C3] |
| Contraste de luminância para leitura sem erro | ≥ 20% (requisito FAA posterior: 30%) | [C1]; Xing 2007 [C2] |
| Cores para identificar categorias | < 7 (erros de omissão crescem acima de 6) | [C2] §IV-3; [C1] |
| Conjuntos de codificação por cor | ≤ 3 | [C2] |
| Vermelho | só emergência/alerta | [C2] §V-5; [C4] |
| Amarelo | só cautela/aviso | [C2]; [C4] |
| Texto vermelho sobre preto | ~10% de contraste: ruim. Usar caixa vermelha com texto branco | [C1]; [C5] §4.6.4.3 |
| Azul puro | nunca para texto, símbolo pequeno ou fundo | [C4] |
| Daltonismo | informação crítica nunca só por cor: usar também forma, sigla ou piscar (cor + forma: > 98% de acerto em todos os tipos); prevalência em homens: deutan 6%, protan 2% | [C3]; [C4] |
| Piscar | 2–4 Hz para destacar símbolo; ≤ 3 piscadas/s (fotossensibilidade) | Milburn & Mertens 1999 [C7]; WCAG 2.2 SC 2.3.1 [sec.] |
| Pico de branco de referência | 80 cd/m² (sRGB) | [C3] |

### 1.3 Paleta proposta "Sala iluminada" (inferência sobre as fontes acima)

Contrastes calculados com a fórmula de luminância da WCAG (`view2d/temas.ts`). Não incluem o reflexo da
sala: **medir com fotômetro no local** antes de fixar.

| Elemento | Cor | Contraste | Base |
|---|---|---|---|
| Fundo | #9B9B9B | — | ITWP [C6] |
| Mapas, anéis | #7A7A7A | 1,5:1 (segmentação, não leitura) | faixa de segmentação [C2] |
| Rótulo da posição (dono) | #000000 | 7,6:1 | [C5][C6] |
| Rótulo dos demais | #404040 | 3,7:1 (≥ 3:1) | mesmo matiz, só luminância |
| Handoff de entrada (oferta recebida) | indicativo em caixa branca, texto preto, caixa piscando a 2 Hz até aceitar | 21:1 | "pending-in" com fundo branco [C6]; piscar [C7] |
| Handoff de saída / transferido | caixa #B89C47, texto preto | 7,9:1 | cor "envolvido" do REFGHMI [C5] |
| Point-out / cautela / esteira | caixa #FFE61F, texto preto | 16,6:1 | amarelo de aviso [C5] |
| Alerta STCA/MSAW | caixa #C00000, texto branco, sigla "CA", piscar 2 Hz | 6,5:1 | caixa vermelha [C5]; #FF1A1A daria só 3,9:1 |

- Dono e não dono no mesmo matiz, separados só pela luminância. Isso evita a separação branco/verde do
  STARS, que a Xing aponta como prejudicial para ver conflito na fronteira do setor [C1].
- As caixas vermelha e amarela têm só 2,2–2,3:1 contra o fundo cinza. O alerta é garantido pelo texto
  (6,5:1 e 16,6:1), pela sigla e pelo piscar. Isso atende a regra de não depender só de cor.

**Foco e atenção (inferência sobre [C1][C2][C7]):**
- Cor só para o que pede ação: estado do handoff, alerta e cautela. O resto em tons de cinza.
- Piscar só para o que exige resposta (oferta de handoff, alerta novo), e parar quando reconhecido.
- No máximo 3 codificações por cor ao mesmo tempo: estado, alerta e cautela.

---

## 2. Transferência e handoff

### 2.1 Conceitos
- **Transferência de controle** e **transferência de comunicações** são eventos distintos. O receptor
  aceita o controle; depois o transferidor manda a aeronave chamar a nova frequência. No OLDI, "Transferred"
  é o estado em que a unidade adjacente aceitou o controle após a mensagem TOC [O1][O2].
- Antes de aceitar, o receptor confirma a correlação entre o alvo e o bloco de dados. Com o handoff
  iniciado ou aceito, o transferidor só altera trajetória, nível ou velocidade com aprovação do receptor
  [FAA JO 7110.65, 5-4, [sec.]].
- Condições de transferência (ponto, nível, hora) vêm da carta de acordo operacional entre órgãos
  (modelo EUROCONTROL [O3]; exemplo regional: LoA ACC Curitiba–Assunção [O4]).

### 2.2 Estados de uma aeronave vista por um setor (inferência coerente com [O1][O2])

```
não concernido → notificado (estimada recebida) → coordenado (nível/ponto/hora acordados)
→ HANDOFF PENDENTE ENTRADA (pisca) → ASSUMIDO (sob controle)
→ HANDOFF PENDENTE SAÍDA → TRANSFERIDO (aceito; comunicação ainda aqui)
→ COMUNICAÇÃO TRANSFERIDA (encerrado)
```

Cada transição vira evento na linha do tempo, com hora. Para a avaliação, as transições avaliáveis são:
oferta feita antes do limite, aceitação, transferência de comunicações e cotejamento da frequência.
Hoje o motor só registra a **mudança de dono geométrica** (polígono). O handoff por ação do operador
fica para a próxima etapa, reaproveitando os mesmos eventos.

### 2.3 Comandos de plano de voo e de controle
- No SAGITARIO, o plano de voo aparece integrado à tela radar, como strip eletrônica [O5][O6].
  O manual da interface não é público.
- **Conjunto proposto (inferência):**
  - nível autorizado (CFL) e nível de saída (XFL);
  - proa (com lado da curva), velocidade (kt ou Mach), direto a fixo, rota (sequência de fixos), espera;
  - pista e aproximação, código SSR;
  - oferta, aceite e retomada do handoff, e transferência de comunicações (frequência).
- Já existem no motor: proa, nível e velocidade. Faltam os demais.

---

## 3. Características e desempenho real

### 3.1 BADA (EUROCONTROL)
- **Modelo:** energia total, (T−D)·V = m·g·dh/dt + m·V·dV/dt. Dele saem a razão de subida/descida e a
  aceleração, em função de peso, altitude e temperatura [B2].
- **Famílias** [B2]:

  | Família | Cobertura (voos IFR ECAC) | Modelos |
  |---|---|---|
  | BADA 3 | 100% | 264 + 1.641 sinônimos |
  | BADA 4 | 84,5% | 126 |
  | BADA H (helicópteros) | 96% | 26 |

- **Licença** [B3][B4][B5]:
  - É gratuita, mas só para **pessoa jurídica**, por alguém com poder de assinatura. Pede-se pelo OneSky
    Online e vale 2 anos.
  - O BADA 4 depende de aprovação dos fabricantes, projeto a projeto.
  - **Proibido:** distribuir os arquivos de coeficientes ou "resultados de cálculo" a quem não for usuário
    licenciado sem aprovação escrita; exibir o BADA em qualquer site da web; modificar os arquivos.
  - Uso restrito a ATM e não crítico para a segurança. Treino em simulador cabe nisso (inferência, a
    confirmar com a EUROCONTROL).
- **Abertos desde 2025:** a especificação e a biblioteca de referência pyBADA (EUPL-1.2) estão no GitHub.
  Os coeficientes continuam sob licença [B5][B6].

**Consequência para o projeto:** os arquivos BADA **não podem** ir para o repositório nem para a página
publicada. Isso também é coerente com a regra do projeto, "nenhum dado operacional restrito no
repositório". Atenção: se a cláusula sobre "resultados de cálculo" for lida de forma estrita, até replays
gravados com BADA ficam restritos. Esse ponto precisa ser perguntado à EUROCONTROL.

### 3.2 Alternativa aberta: OpenAP
- **OpenAP** (TU Delft; Sun, Hoekstra e Ellerbroek, Aerospace 2020) [B7][B8]:
  - licença LGPL-3.0;
  - cerca de 37 tipos com dados; perfis cinemáticos (WRAP) para 17 e polar de arrasto para 26;
  - empuxo, combustível e emissões.
- **Exemplo WRAP do A320** [B8]: CAS de subida 151 m/s, Mach 0,78, razão de subida 8,4 m/s em CAS
  constante e teto de cruzeiro máximo 11,06 km.
- **Precedente:** o simulador BlueSky (TU Delft) usa OpenAP como padrão e BADA só se o usuário tiver os
  arquivos numa pasta local [B9].
- Precisão do OpenAP comparada ao BADA: não lida (artigo bloqueado).

### 3.3 O que o motor precisa
- **Atmosfera ISA** (constantes em [B10]) e conversões CAS↔TAS↔Mach (fórmulas BADA/pyBADA [B10]), com
  altitude de transição CAS/Mach.
  - Hoje o motor usa uma "GS" única, sem atmosfera nem vento: é a principal lacuna de realismo.
- **Razão de subida/descida** em função de altitude, peso e temperatura (BADA ou WRAP), e não os
  1.500 ft/min fixos de hoje.
- **Curva** pela inclinação: ω = g·tan φ / V_TAS (cálculo meu).
  - Com 25° de inclinação e 250 kt TAS dá cerca de 2,0°/s. Os 3°/s (curva padrão [B11]) só dominam
    abaixo de uns 170 kt.
  - O A5 continua com 3°/s, porque é premissa do teste de aceite congelado.
- **Aceleração e envelope:** velocidades mínimas e máximas por altitude e teto de cada tipo.

### 3.4 Arquitetura proposta (inferência sobre [B6][B9])

```
core/desempenho.ts   interface ModeloDesempenho { cas/mach por fase, rocd(alt, peso, ΔISA), envelope, curva }
  ├─ OpenAPProvider   padrão; dados LGPL no repositório (com licença e aviso)
  ├─ BadaProvider     só o leitor e as equações (especificação pública); arquivos carregados pelo
  │                   usuário licenciado em tempo de execução (File API), em memória, nunca enviados
  └─ TabelaProvider   tabela própria para tipos sem cobertura (turbo-hélices regionais), com fonte por linha
.gitignore + checagem no CI: bloqueia *.OPF, *.APF, *.PTF, *.PTD e xml BADA
```

---

## 4. Lado controlador e lado piloto

### 4.1 Pseudopiloto humano (referência atual)
- **EUROCONTROL ESCAPE:** o pseudopiloto transcreve as ordens numa posição própria [P1].
  - Desde 2021 aceita pseudopilotos remotos (até 6, na Espanha).
  - Já rodou com até 70 posições de pseudopiloto e 1.000 planos de voo [P1][P2].
- **HungaroControl:** 34 posições de controlador para 27 de pseudopiloto [P3].
- **Aeronaves por pseudopiloto:** não encontrei número publicado. Medir nos ensaios.
- **ICEA/DECEA:** não achei documentação pública do pseudopiloto nos simuladores radar.
  **Pergunta ao idealizador:** como funciona hoje no CRCEA-SE/ICEA? Quantas aeronaves por pseudopiloto,
  e há voz por VCS?

### 4.2 Pseudopiloto por IA
- **Arquitetura** (Zuluaga-Gomez et al. 2023 [P4] [sec.]): reconhecimento de fala → extração de
  indicativo, comando e valor → gerador de cotejamento → síntese de voz.
  - Erro de palavra de 5,5% com áudio bom e 15,9% com áudio ruim.
  - Indicativo acima de 96% quando se usam os dados de vigilância.
- **Contexto reduz erro:** usar as autorizações prováveis (setor, tráfego presente) cortou cerca de 50% do
  erro de reconhecimento [P5].
- **DLR:** 65–96% de acerto por comando, conforme o ambiente [P6] [sec.].
- **Risco principal:** todos esses resultados são em **inglês**. Não achei resultado publicado para
  português nem para a fraseologia do MCA 100-16.

### 4.3 Fraseologia e cotejamento
- **MCA 100-16** (Fraseologia de Tráfego Aéreo, DECEA), edição de 2016, alinhada ao Doc 4444 [P7]:
  - há divergência entre cópias sobre a portaria;
  - **conferir a edição vigente** em publicacoes.decea.mil.br, que bloqueou o acesso aqui.
- **Itens de cotejamento obrigatório:** autorizações de rota; instruções de pista; ajuste de altímetro;
  código SSR; nível, proa e velocidade; nível de transição; e novas frequências.
  - Fonte: ICAO Doc 4444 §4.5.7.5, **lido via fonte secundária** [P8]. Conferir no texto da ICAO e na
    ICA 100-37.
- Nenhuma frase-modelo foi reproduzida sem ler a norma. As frases do simulador devem sair do MCA 100-16
  vigente, com a referência do item.

### 4.4 Modos de operação propostos (inferência sobre [P1]–[P6])

| Modo | Como funciona | Quando |
|---|---|---|
| **A. Pseudopiloto humano** | Estação própria, em outra tela ou máquina. Lista das aeronaves dele, comandos por teclado com atalhos, cotejamento falado pelo pseudopiloto. Pode ser remoto, como no ESCAPE. | já: é a referência de fidelidade e o que o DECEA conhece |
| **B. IA por texto** | O controlador digita a autorização na fraseologia. O sistema extrai comando e valor, a aeronave executa e responde o cotejamento por escrito. Cotejamento errado ou ausente vira evento avaliável. | próxima etapa. Isola o erro de entendimento do erro de voz e cria o corpus em português. |
| **C. IA por voz** | Fala → texto → comando → cotejamento em voz sintetizada, restrito ao contexto do setor. Mostra o que entendeu antes de executar. Sempre com volta para o pseudopiloto humano. | depois de medir, em português, o erro de palavra e o acerto por comando |

**Comum aos três:**
- o mesmo motor e o mesmo log de eventos;
- a mesma máquina de estados de handoff;
- a IA pode **errar de propósito no cotejamento**, sob controle do instrutor, para treinar a detecção de
  cotejamento incorreto (inferência, alinhada à competência de comunicação do Doc 10056).

---

## 5. Decisões pedidas ao idealizador

1. **Fundo padrão:** adotar o "Sala iluminada" (#9B9B9B, texto preto), mantendo STARS preto e SAGITARIO
   como opções?
2. **BADA:** a organização (CRCEA-SE ou DECEA) pede a licença como pessoa jurídica? Enquanto isso, o
   padrão é o OpenAP.
3. **Pseudopiloto:** como é hoje no CRCEA-SE/ICEA (aeronaves por pseudopiloto, voz)? Começamos pelo modo A
   e, em paralelo, pelo B (IA por texto)?
4. **Fraseologia:** pode enviar o PDF do MCA 100-16 vigente e da ICA 100-37? Aqui o site do DECEA recusou
   o acesso.
5. **Cartas de acordo:** os pontos e níveis de transferência entre APP-SP, APP-RJ, ACC-CW e ACC-BS seguem
   ilustrativos na Fase 1? As cartas reais seriam dado operacional restrito.

## 6. Ordem de implementação sugerida (inferência)

| # | Etapa | Depende de |
|---|---|---|
| 1 | Tema "Sala iluminada" + caixas de estado (handoff, cautela, alerta) com piscar a 2 Hz — **feito 08/12/2026** | decisão 1 |
| 2 | Atmosfera ISA, CAS/TAS/Mach e vento no motor; `ModeloDesempenho` com OpenAP — **feito 08/12/2026** (`docs/desempenho.md`) | — |
| 3 | Máquina de estados de handoff + transferência de comunicações + eventos — **feito 08/12/2026** (`docs/handoff.md`) | — |
| 4 | Comandos de plano de voo (CFL/XFL, direto, rota, espera, SSR) e strip eletrônica — **feito 08/12/2026** (`docs/plano_de_voo.md`) | 3 |
| 5 | Estação de pseudopiloto (modo A), mesma página ou janela separada — **feito 08/12/2026** (`docs/pseudopiloto.md`) | 4 |
| 6 | IA por texto com cotejamento (modo B) | 4, decisão 4 |
| 7 | BadaProvider com carga local | decisão 2 |
| 8 | IA por voz (modo C) | 6 e medição em português |

Cada etapa com medição antes e depois e teste de aceite, como nas fases anteriores. O A5 continua
congelado com 3°/s.

## 7. Não lido ou não encontrado
- **Não lidos (bloqueados):** Xing Parte II; HF-STD-001B e HF-STD-010A (texto integral); ISO 9241-303;
  padrão de cor da NATS; MCA 100-16 e ICA 100-37 no site do DECEA; Doc 4444 (texto original);
  OpenAP × BADA (precisão); manual do SAGITARIO.
- **Não encontrados:**
  - aeronaves por pseudopiloto;
  - documentação do pseudopiloto no ICEA;
  - resultados de reconhecimento de fala ATC em português;
  - fonte oficial do piscar do handoff no STARS (só manual de simulador amador).

## Referências

**Cores e tela**
- [C1] Xing, J. *Color Analysis in ATC Displays, Part I: Radar Displays.* FAA DOT/FAA/AM-06/22, 2006. https://www.faa.gov/sites/faa.gov/files/data_research/research/med_humanfacs/oamtechreports/200622.pdf
- [C2] Xing, J. *Developing the FAA's Requirements for Color Use in ATC Displays.* DOT/FAA/AM-07/10, 2007. https://www.faa.gov/sites/faa.gov/files/data_research/research/med_humanfacs/oamtechreports/200710.pdf
- [C3] Gildea, Milburn & Post. *Development of a Standard Palette for Color Coding ATC Displays.* DOT/FAA/AM-18/18, 2018. https://www.faa.gov/sites/faa.gov/files/data_research/research/med_humanfacs/oamtechreports/201818.pdf
- [C4] FAA JO 7210.3, cap. 3, seção 9 (Color Displays – Terminal). https://www.faa.gov/air_traffic/publications/atpubs/foa_html/chap3_section_9.html — conferir edição vigente
- [C5] EUROCONTROL EEC Report 292. *HMI Reference System for En-Route ATC*, 1995. https://www.eurocontrol.int/archive_download/all/node/10206
- [C6] EUROCONTROL. *ITWP Baseline HMI Description*, ed. 1.0, 2020. https://www.eurocontrol.int/archive_download/all/node/10491
- [C7] Milburn & Mertens. *Optimizing Blink Parameters…* DOT/FAA/AM-99/8, 1999. https://www.faa.gov/sites/faa.gov/files/data_research/research/med_humanfacs/oamtechreports/AM99-08.pdf
- [C8] Piepenbrock, Mayr & Buchner. Human Factors 56(5):942–951, 2014 [sec.]; Buchner & Baumgartner. Ergonomics 50(7):1036–1063, 2007 [sec.]
- [C9] Dobres, Chahine & Reimer. Applied Ergonomics 60:68–73, 2017 [sec.]. https://pubmed.ncbi.nlm.nih.gov/28166901/

**Handoff e plano de voo**
- [O1] ICAO MID. *AIDC/OLDI Seminar*, 2014. https://www.icao.int/MID/Documents/2014/AIDC-OLDI%20Seminar/1-%20MID%20AIDC_OLDI%20ICAO%20EUR_NAT.pdf
- [O2] EUROCONTROL. *Specification OLDI 6.0* (consulta pública, dez/2025). https://www.eurocontrol.int/sites/default/files/2025-12/eurocontrol-specification-olid-6-0-for-public-consultation.pdf
- [O3] EUROCONTROL. *LoA template*. https://icao.int/SAM/Documents/2022-RLA06901-SAMNORTE/eurocontrol-loa-template-08102020.pdf
- [O4] LoA ACC Curitiba – ACC Asunción. https://www.icao.int/sites/default/files/sp-files/SAM/Documents/2010/ATMSAMMULT/ATM%20CNS%20argbolbraparuruNE04_LOA%20ACC%20CURITIBA%20Y%20ASUNCI%C3%93N.pdf
- [O5] Revista Pesquisa FAPESP, "Mais controle no céu", 2016. https://revistapesquisa.fapesp.br/2016/09/23/mais-controle-no-ceu/
- [O6] Atech, CFPS (ICAO SAM, 2021). https://www.icao.int/sites/default/files/sp-files/SAM/Documents/2021-RLA06901-IIGTINTEROP/ATECH_CFPS_PRESENTATION_RevA.pdf
- FAA JO 7110.65, cap. 5, seção 4 [sec.]. https://www.faa.gov/air_traffic/publications/atpubs/atc_html/chap5_section_4.html

**Desempenho**
- [B1] EUROCONTROL. *Base of Aircraft Data (BADA)*. https://www.eurocontrol.int/model/bada
- [B2] Nuic, A. *BADA – latest evolutions*, Showcase Summit 2025. https://www.eurocontrol.int/sites/default/files/2025-11/eurocontrol-showcase-summit-bada-latest-evolutions.pdf
- [B3] EUROCONTROL. *User guide for requesting BADA access*, 2024. https://www.eurocontrol.int/sites/default/files/2024-09/eurocontrol-user-guide-bada-access.pdf
- [B4] Licença padrão BADA (2019). https://www.eurocontrol.int/sites/default/files/2020-06/bada-standard-licence-information.pdf
- [B5] Licença BADA (2025). https://www.eurocontrol.int/sites/default/files/2025-07/bada-licence-information-family-4.pdf
- [B6] pyBADA. https://github.com/eurocontrol-bada/pybada
- [B7] Sun, Hoekstra & Ellerbroek. *OpenAP*, Aerospace 7(8):104, 2020. https://doi.org/10.3390/aerospace7080104
- [B8] OpenAP 2.6.2. https://github.com/junzis/openap
- [B9] BlueSky (TU Delft). https://github.com/TUDelft-CNS-ATM/bluesky
- [B10] pyBADA, `atmosphere.py` e `constants.py` (ISA e CAS/TAS/Mach). https://github.com/eurocontrol-bada/pybada/tree/main/src/pyBADA
- [B11] FAA Pilot/Controller Glossary, "Standard rate turn". https://www.faa.gov/air_traffic/publications/atpubs/pcg_html/glossary-s.html

**Lado piloto e fraseologia**
- [P1] EUROCONTROL. Pilotagem remota no ESCAPE, 2021. https://www.eurocontrol.int/news/new-remote-piloting-function-escape-eurocontrol-innovation-hub-atc-simulator-adds-greater
- [P2] EUROCONTROL. ESCAPE. https://www.eurocontrol.int/simulator/escape
- [P3] HungaroControl. Simulation services. https://en.hungarocontrol.hu/event/aviation-festival-africa-2017/simulation-services
- [P4] Zuluaga-Gomez et al. *A Virtual Simulation-Pilot Agent for Training of ATCos.* Aerospace 10(5):490, 2023 [sec.]. https://arxiv.org/abs/2304.07842
- [P5] Schäfer, D. *Context-sensitive speech recognition in the ATC simulation.* EUROCONTROL EEC Note 02/2001. https://www.eurocontrol.int/sites/default/files/library/004_Context-sensitive_Speech_Recognition.pdf
- [P6] Helmke et al. (DLR), SESAR Innovation Days 2021/2022 [sec.]. https://www.sesarju.eu/sites/default/files/documents/sid/2022/paper_22.pdf
- [P7] DECEA. MCA 100-16, *Fraseologia de Tráfego Aéreo*, 2016 (cópia não oficial; conferir edição vigente em publicacoes.decea.mil.br). https://www.resgateaeromedico.com.br/wp-content/uploads/2016/03/MCA-100-16.pdf
- [P8] IVAO, *Readback* (secundária para o Doc 4444 §4.5.7.5). https://wiki.ivao.aero/en/home/training/documentation/Readback
