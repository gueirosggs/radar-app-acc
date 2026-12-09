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
| APP-RJ 01–07 | TMA Rio de Janeiro SECT 01–07 | FL195 ou FL245 / 6500 FT AMSL; 06: FL120 / 1000 FT; 07: FL070 / 1000 FT |
| ACC-CW 05–11, 17, 18 | FIR Curitiba SECT (só os que tocam a área do simulador) | UNL / GND |
| ACC-BS 01AL/AU, 01BL/BU, 02L/U, 03L/U, 04–09, 10A–C, 12, 18 | FIR Brasília SECT (idem) | L: FL350 / GND; U: UNL / FL350; demais UNL / GND |
| ACC-RE 15, ACC-AO 08 (vizinhos, sempre automáticos) | FIR Recife SECT 15 (ES), FIR Atlântico SECT 08 (oceano; só HF) | UNL / GND |

São 50 setores. **Três cenários de treino** (agrupamentos prontos no seletor de posição): **APP-SP** (13 setores), **APP-RJ** (7) e **ACC** (ACC-CW + ACC-BS na área, 28). Há ainda APP-SP baixos (09–12), ACC-CW e ACC-BS separados.
O controlador pode montar outros pelas caixas "Setores no meu console".
Os setores que não estão no console de ninguém seguem automáticos, por regra (plano de voo, rotas e vetores); não há IA envolvida.

## Simplificações (todas "a conferir")

1. **CTR não importada.** Abaixo do piso publicado das TMAs (5500/6500/1000 FT) ficam as CTRs, que estão na AIP AD 2.17.
   Para o simulador não entregar a final ao ACC, o setor da TMA desce até o solo. O piso publicado fica registrado em `piso_aip_ft`.
2. **Setores sobrepostos.** Na mesma TMA, setores com o mesmo piso se sobrepõem lateralmente (ex.: TMA-SP 07 e 09/10).
   Adotei esta leitura: vence o setor "embutido", o de teto mais baixo (prioridade 60 + (25000 − teto)/1000). Conferir com o MODOP do APP.
3. **Setores "F" e alternativas.** SP 02F/03F, RJ 03F/04F, CW 06F/18F e BS 07A/07B repetem áreas de outros setores, ou seja, são configurações alternativas.
   O significado exato não está no ENR 2.1, então ficaram de fora.
4. **Envelope da TMA.** O ENR 2.1 define a "Rio de Janeiro 1 TMA" e a "São Paulo 1 TMA" como a união dos setores,
   com teto no FL245 (RJ: piso 6500 FT AMSL; classe A entre FL245 e FL145, C abaixo). Mas os setores publicados não
   cobrem toda a coluna: sobre SBRJ não há setor acima do FL070 (07), nem sobre SBGL acima do FL120 (06).
   Esse espaço é da TMA, ou seja, do APP, e não do ACC (correção do idealizador, 09/12/2026; a primeira versão o
   entregava ao ACC-CW 08). O importador cria um volume "complemento" para cada setor, do teto do setor ao teto
   da TMA. Ele pertence ao mesmo setor e tem prioridade 20, de modo que qualquer setor publicado vence. São 12 complementos (RJ 01, 03–07;
   SP 03, 05, 09–12). **Qual setor responde nessa camada não está no ENR 2.1**; a atribuição ao setor de baixo é do
   projeto. Conferir com o MODOP.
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
| Vértices quase coincidentes | RJ 01/03 × 02: 0,016 NM; CW 07 × RE 15: 0,023 NM; SP 08 × 05/06/07/09: 0,031 NM; AO 08 × CW 06: 0,068 e 0,248 NM | arredondamento de segundos entre FIR/setores publicados em separado; desprezível para o simulador |
| TMA-SP × fronteira CW/BS | vértice a 0,37 NM do limite das FIR, perto de SBSP | a TMA atravessa o limite das FIR; sem efeito (a TMA tem prioridade) |
| TMA-SP: setores sobrepostos com o mesmo piso | 08×09, 04×05, 08×12, 02×10, 07×09, 04/05/11 até FL100; 04×05 e 03×04 até FL135; **nenhuma acima do FL135** | estrutura em camadas: setores baixos "embutidos" nos altos; regra do embutido (item 2) |
| TMA-RJ 02 × 03 | ≈ 770 NM² (02 tem ≈ 1130 NM²), do 6500 FT ao FL195 | **publicado assim.** Pela regra do embutido, até FL195 vale o 03 e acima vale o 02. A conferir com o MODOP |

**Superiores**

| Achado | Situação |
|---|---|
| Envelope das TMAs: "São Paulo 1 TMA" e "Rio de Janeiro 1 TMA" = união dos setores, teto FL245 | acima: ACC |
| TMA-SP: todos os setores baixos (FL100/FL135) têm setor publicado acima até o FL245 | complementos nunca vencem; coerente |
| **TMA-RJ: camada FL195–FL245 só tem o setor 02** (01, 03, 04, 05 param no FL195) | ≈ 88% da área da TMA-RJ sem setor publicado nessa camada (≈ 7.700 NM²). Hoje fica com o complemento do setor de baixo. **Principal ponto a conferir com o MODOP do APP-RJ** |
| TMA-RJ: sobre SBRJ acima do FL070 (07) e sobre SBGL acima do FL120 (06) | complemento do 07/06 (correção do idealizador) |
| ACC-BS 01A, 01B, 02, 03: L até FL350, U acima | sem fresta: piso do U = teto do L |
| ACC-CW: sem divisão vertical (GND–UNL) | como publicado |
| Abaixo do piso das TMAs (CTR) | item 1 |

Fora do escopo, mas na caixa: TMA Curitiba, TMA Macaé e parte da TMA Belo Horizonte (setorizadas no ENR 2.1) não foram importadas; quem
responde ali é o ACC.

## Atualizar

```bash
python3 -I tools/importar_setores_aip.py <ENR 2.1 em texto> "A 23-2026" 2026-11-26
```

O texto se obtém salvando a página e convertendo-a para texto, uma célula por linha.
O importador para com erro se encontrar arco, fronteira ou um trecho que não reconheça; assim nada entra calado.
Testes: `tests/aip_vigente.test.ts`.

## Setores "F" e totais por órgão (consulta 09/12/2026, A 23-2026; conferir edição vigente)
- Os volumes "F" têm a frequência de **outro** setor: TMA-SP 02F usa a do SECT 03 e 03F a do SECT 02; TMA-RJ 03F e 04F, FIR Curitiba 06F e 18F usam a do setor de mesmo número. Leitura do projeto: são frações de espaço aéreo trabalhadas por outro setor, não posições à parte (confirmar no MODOP).
- Totais publicados: TMA São Paulo 13 (+02F, 03F); TMA Rio de Janeiro 7 (+03F, 04F); FIR Brasília 28; FIR Curitiba 18 (+06F, 18F). O idealizador informa 14 setores no APP-SP — o 14º não consta da ENR 2.1 vigente.
