# Setorização da AIP vigente (espaço `aip-vigente`)

## Fonte

AIP Brasil, ENR 2.1 (FIR, UIR, TMA e CTA), eAIP publicado pelo DECEA no AISWEB:
<https://aisweb.decea.mil.br/eaip/A%2023-2026_2026_11_26/eAIP/ENR%202.1-pt-BR.html>.
O AIRAC é o A 23-2026, vigente desde 26/11/2026. **Conferir edição vigente**: as A 24 e A 25-2026 entram em 24/12/2026.
Para atualizar, rode o importador com o texto da edição nova.

A AIP é pública. Entram no repositório só a geometria e os limites verticais, sempre com a citação da AIP.
A página baixada fica fora do git.

## O que entra

| Órgão no simulador | Setores da AIP | Limites (teto / piso publicados) |
|---|---|---|
| APP-SP 01–13 | TMA São Paulo SECT 01–13 | FL245, FL135 ou FL100 / 5500 FT AMSL; 06 e 13: FL245 / FL135 |
| APP-RJ 01–07 | TMA Rio de Janeiro SECT 01–07; 03F e 04F como frações do 03 e do 04 (item 3) | FL195 ou FL245 / 6500 FT AMSL; 06: FL120 / 1000 FT; 07: FL070 / 1000 FT; 03F: FL120 / 6500 FT AMSL; 04F: FL195 / FL120 |
| ACC-CW 05–11, 17, 18 | FIR Curitiba SECT (só os que tocam a área do simulador) | UNL / GND |
| ACC-BS 01AL/AU, 01BL/BU, 02L/U, 03L/U, 04–09, 10A–C, 12, 18 | FIR Brasília SECT (idem) | L: FL350 / GND; U: UNL / FL350; demais UNL / GND |
| ACC-RE 15, ACC-AO 08 (vizinhos, sempre automáticos) | FIR Recife SECT 15 (ES), FIR Atlântico SECT 08 (oceano; só HF) | UNL / GND |

São 50 setores (52 volumes publicados: as frações TMA-RJ 03F e 04F pertencem ao 03 e ao 04). **Três cenários de treino** (agrupamentos prontos no seletor de posição): **APP-SP** (13 setores), **APP-RJ** (7) e **ACC** (ACC-CW + ACC-BS na área, 28). Há ainda APP-SP baixos (09–12), ACC-CW e ACC-BS separados.
O controlador pode montar outros pelas caixas "Setores no meu console".
Os setores que não estão no console de ninguém seguem automáticos, por regra (plano de voo, rotas e vetores); não há IA envolvida.

## Simplificações (todas "a conferir")

1. **CTR não importada.** Abaixo do piso publicado das TMAs (5500/6500/1000 FT) ficam as CTRs, que estão na AIP AD 2.17.
   Para o simulador não entregar a final ao ACC, o setor da TMA desce até o solo. O piso publicado fica registrado em `piso_aip_ft`.
2. **Setores sobrepostos.** Na mesma TMA, setores com o mesmo piso se sobrepõem lateralmente (ex.: TMA-SP 07 e 09/10).
   Adotei esta leitura: vence o setor "embutido", o de teto mais baixo (prioridade 60 + (25000 − teto)/1000). Conferir com o MODOP do APP.
3. **Setores "F" e alternativas.** SP 02F/03F, CW 06F/18F e BS 07A/07B repetem áreas de outros setores (100% da área coberta por outro setor do mesmo órgão; medido em 11/12/2026), ou seja, são configurações alternativas.
   O significado exato não está no ENR 2.1, então ficaram de fora.
   **TMA-RJ 03F e 04F são exceção.** Até 11/12/2026 também ficavam de fora, e isso era erro meu: ≈ 83% da área deles não tem outro setor (só o 02 sobrepõe, ≈ 17%).
   Sem eles, a área oeste da TMA-RJ (Volta Redonda, Barra do Piraí, Angra dos Reis, Mangaratiba) caía no ACC-CW 08 em todos os níveis: 15,6% da área lateral da TMA-RJ.
   Agora entram como frações (`FRACOES` no importador). O 03F (6500 FT–FL120) é do APP-RJ 03. O 04F (FL120–FL195, e o complemento até o FL245) é do APP-RJ 04.
   Base: na AIP, cada fração tem a frequência PRI do setor de mesmo número; no MOP do APP-RJ 2026/01 (setorização, figs. 4 e 5), nessa área o T-3 vai até o FL120 e o T-4 fica acima.
   O 03F não ganha complemento, porque o 04F está acima dele (`SEM_COMPLEMENTO`). Conferir edição vigente.
4. **Envelope da TMA.** O ENR 2.1 define a "Rio de Janeiro 1 TMA" e a "São Paulo 1 TMA" como a união dos setores,
   com teto no FL245 (RJ: piso 6500 FT AMSL; classe A entre FL245 e FL145, C abaixo). Mas os setores publicados não
   cobrem toda a coluna: sobre SBRJ não há setor acima do FL070 (07), nem sobre SBGL acima do FL120 (06).
   Esse espaço é da TMA, ou seja, do APP, e não do ACC (correção do idealizador, 09/12/2026; a primeira versão o
   entregava ao ACC-CW 08). O importador cria um volume "complemento" para cada setor, do teto do setor ao teto
   da TMA. Ele pertence ao mesmo setor e tem prioridade 20, de modo que qualquer setor publicado vence. São 13 complementos (RJ 01, 03–07 e 04F;
   SP 03, 05, 09–12). **Qual setor responde nessa camada não está no ENR 2.1**; a atribuição ao setor de baixo é do
   projeto. Conferir com o MODOP.
   No MOP do APP-RJ 2026/01 (setorização), o T-1, o T-3, o T-4 e o T-5 vão até o FL245, como o complemento. Nenhum desenho do MOP mostra setor acima do T-6 e do T-7 (FL120): o simulador mantém o complemento do 06 e do 07.
5. **Geometria.** Os lados são retos entre os vértices publicados; nenhum dos setores importados tem arco ou trecho de fronteira.
   Na página da A 23-2026, dois vértices da FIR Brasília 02/03 vieram com as células trocadas. O importador escolhe o pareamento de caminho mais curto (função `desembaralhar`).
6. **Frequências: as publicadas** (decisão do idealizador, 09/12/2026), em `data/frequencias_aip.json`. De cada setor
   entra a PRI do indicativo de controle (SAO PAULO/RIO CONTROL, CURITIBA/BRASILIA CENTER); ficam fora FIS, METEORO e
   EMERG. Setor de ACC com duas ou mais PRI (estações diferentes) mostra todas: "124,000/125,350". A FIR Brasília 01AU
   não tem PRI de controle no ENR 2.1; usa a SRY (127,300). A mesma frequência pode servir a mais de um setor (02L/02U).
   Só para treinamento.
7. **Corredor SP-RJ.** O corredor da ponte aérea é um desenho do projeto e não existe na AIP, por isso não entra nesta variante.

## Análise das fronteiras laterais e superiores (09/12/2026)

Script de verificação: grade de 1–2 NM dentro da união lateral de cada órgão, contando setores por ponto e por nível
(piso = o publicado). Resultado, com o que foi corrigido:

**Laterais**

| Achado | Tamanho | Situação |
|---|---|---|
| FIR Brasília 02L × 03L se sobrepunham | ≈ 240 NM² | **Erro meu, corrigido.** A página traz dois vértices com células cruzadas; o importador agora testa pareamento **e ordem** e fica com o caminho mais curto até o vértice seguinte. Sobreposição: 0 |
| Recorte por "vértice dentro da caixa" perdia setores grandes | ES, oceano e o canto NW sem ACC | **Corrigido.** Entram FIR Recife 15, FIR Atlântico 08 e FIR Brasília 12. Vazio de ACC restante na caixa: 3 pontos (≈ 12 NM², a SE, fresta de desenho entre FIRs) |
| ACC-CW × ACC-BS | 0 sobreposição | ok |
| Vértices quase coincidentes | RJ 01/03 × 02: 0,016 NM; RJ 03F × 04F (primeiro vértice): 0,154 NM; CW 07 × RE 15: 0,023 NM; SP 08 × 05/06/07/09: 0,031 NM; AO 08 × CW 06: 0,068 e 0,248 NM | arredondamento de segundos entre FIR/setores publicados em separado; desprezível para o simulador |
| TMA-SP × fronteira CW/BS | vértice a 0,37 NM do limite das FIR, perto de SBSP | a TMA atravessa o limite das FIR; sem efeito (a TMA tem prioridade) |
| TMA-SP: setores sobrepostos com o mesmo piso | 08×09, 04×05, 08×12, 02×10, 07×09, 04/05/11 até FL100; 04×05 e 03×04 até FL135; **nenhuma acima do FL135** | estrutura em camadas: setores baixos "embutidos" nos altos; regra do embutido (item 2) |
| TMA-RJ 02 × 03, 03F e 04F | o 02 (≈ 1130 NM²) fica inteiro dentro do 03 (≈ 770 NM², do 6500 FT ao FL195) e do 03F/04F (≈ 370 NM², do 6500 FT ao FL195) | **publicado assim.** Pela regra do embutido, até o FL195 vale o 03/03F/04F e acima vale o 02. O MOP do APP-RJ 2026/01 diverge: o T-2 (SCR) tem a área e as frequências do SECT 02, mas vai de 1000 FT (inclusive) a 6500 FT (exclusive), e acima ficam o T-3 e o T-4. **Decisão do idealizador (11/12/2026): seguir o MOP.** O 02 vai de 1000 FT (no simulador, do solo) a 6500 FT e vence no corredor; acima, 03/03F, 04F e os complementos (`LIMITES_MOP` no importador; o publicado fica em `limites_aip`) |

**Superiores**

| Achado | Situação |
|---|---|
| Envelope das TMAs: "São Paulo 1 TMA" e "Rio de Janeiro 1 TMA" = união dos setores, teto FL245 | acima: ACC |
| TMA-SP: todos os setores baixos (FL100/FL135) têm setor publicado acima até o FL245 | complementos nunca vencem; coerente |
| **TMA-RJ: camada FL195–FL245 só tem o setor 02** (01, 03, 04, 05 param no FL195) | ≈ 88% da área da TMA-RJ sem setor publicado nessa camada (≈ 7.700 NM²; 89% com o 03F/04F na conta). Fica com o complemento do setor de baixo. O MOP do APP-RJ 2026/01 (setorização) leva o T-1, o T-3, o T-4 e o T-5 até o FL245, o que coincide com os complementos (11/12/2026) |
| TMA-RJ: sobre SBRJ acima do FL070 (07) e sobre SBGL acima do FL120 (06) | complemento do 07/06 (correção do idealizador) |
| ACC-BS 01A, 01B, 02, 03: L até FL350, U acima | sem fresta: piso do U = teto do L |
| ACC-CW: sem divisão vertical (GND–UNL) | como publicado |
| Abaixo do piso das TMAs (CTR) | item 1 |

Fora do escopo, mas na caixa: TMA Curitiba, TMA Macaé e parte da TMA Belo Horizonte (setorizadas no ENR 2.1) não foram importadas; quem
responde ali é o ACC.

## Comparação com o MOP do APP-RJ 2026/01 (11/12/2026; conferir edição vigente)

Os desenhos de setorização do MOP (figs. 2 a 9, "configuração conforme ARC em vigor") usam os mesmos polígonos do ENR 2.1.
A divisão lateral bate. As diferenças são verticais.

| MOP | ENR 2.1 (A 23-2026) | Vertical no MOP | Vertical no ENR 2.1 | Simulador (11/12/2026) |
|---|---|---|---|---|
| T-1 | SECT 01 | FL245 (excl.) / 6500, 3500 ou 1000 FT, conforme a camada da TMA | FL195 / 6500 FT | 01 até o FL195 + complemento até o FL245 |
| T-2 (SCR) | SECT 02 (mesma PRI e SRY) | 6500 FT (excl.) / 1000 FT (incl.) | FL245 / 6500 FT | pelo MOP (decisão do idealizador, 11/12/2026): 02 até 6500 FT; acima, 03/03F e 04F |
| T-3 | SECT 03 + 03F | FL245 (no 03F, FL120 excl.) / 6500 FT | 03: FL195 / 6500 FT; 03F: FL120 / 6500 FT | 03 e 03F (corrigido) |
| T-4 | SECT 04 + 04F | FL245 / 6500 FT; no 04F, FL245 / FL120 (incl.) | 04: FL195 / 6500 FT; 04F: FL195 / FL120 | 04 e 04F (corrigido), complementos até o FL245 |
| T-5 | SECT 05 | FL245 / 6500, 3500 ou 1000 FT | FL195 / 6500 FT | 05 + complemento |
| T-6 | SECT 06 | FL120 (excl.) / 3500 ou 1000 FT | FL120 / 1000 FT | 06 + complemento |
| T-7 | SECT 07 | FL120 (excl.) / 1000 FT | FL070 / 1000 FT | 07 + complemento (cobre o FL120 do MOP) |
| T-8 | não é setor da TMA no ENR 2.1 | acima da TMA-RJ (FL245–UNL) e a oeste dela | — | ACC |

Pisos em pés (6500, 3500, 1000 FT): no simulador o setor vai ao solo (item 1); pisos em FL (04F: FL120) ficam como publicados. No T-2 (SCR) o simulador segue o MOP, não o ENR 2.1 (decisão do idealizador, 11/12/2026).

## Atualizar

```bash
python3 -I tools/importar_setores_aip.py <ENR 2.1 em texto> "A 23-2026" 2026-11-26
```

O texto se obtém salvando a página e convertendo-a para texto, uma célula por linha.
O importador para com erro se encontrar arco, fronteira ou um trecho que não reconheça; assim nada entra calado.
Testes: `tests/aip_vigente.test.ts`.

## Setores "F" e totais por órgão (consulta 09/12/2026, A 23-2026; conferir edição vigente)
- Os volumes "F" têm a frequência de **outro** setor: TMA-SP 02F usa a do SECT 03 e 03F a do SECT 02; TMA-RJ 03F e 04F, FIR Curitiba 06F e 18F usam a do setor de mesmo número. Leitura do projeto: são frações de espaço aéreo trabalhadas por outro setor, não posições à parte (confirmar no MODOP). TMA-RJ 03F/04F: confirmado no MOP do APP-RJ 2026/01 (figs. 4 e 5), trabalhados pelo T-3 e pelo T-4.
- Totais publicados: TMA São Paulo 13 (+02F, 03F); TMA Rio de Janeiro 7 (+03F, 04F); FIR Brasília 28; FIR Curitiba 18 (+06F, 18F). O idealizador informa 14 setores no APP-SP — o 14º não consta da ENR 2.1 vigente.
