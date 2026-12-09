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
| ACC-BS 01AL/AU, 01BL/BU, 02L/U, 03L/U, 04–09, 10A–C, 18 | FIR Brasília SECT (idem) | L: FL350 / GND; U: UNL / FL350; demais UNL / GND |

São 47 setores. **Três cenários de treino** (agrupamentos prontos no seletor de posição): **APP-SP** (13 setores), **APP-RJ** (7) e **ACC** (ACC-CW + ACC-BS na área, 27). Há ainda APP-SP baixos (09–12), ACC-CW e ACC-BS separados.
O controlador pode montar outros pelas caixas "Setores no meu console".
Os setores que não estão no console de ninguém seguem automáticos, por regra (plano de voo, rotas e vetores); não há IA envolvida.

## Simplificações (todas "a conferir")

1. **CTR não importada.** Abaixo do piso publicado das TMAs (5500/6500/1000 FT) ficam as CTRs, que estão na AIP AD 2.17.
   Para o simulador não entregar a final ao ACC, o setor da TMA desce até o solo. O piso publicado fica registrado em `piso_aip_ft`.
2. **Setores sobrepostos.** Na mesma TMA, setores com o mesmo piso se sobrepõem lateralmente (ex.: TMA-SP 07 e 09/10).
   Adotei esta leitura: vence o setor "embutido", o de teto mais baixo (prioridade 60 + (25000 − teto)/1000). Conferir com o MODOP do APP.
3. **Setores "F" e alternativas.** SP 02F/03F, RJ 03F/04F, CW 06F/18F e BS 07A/07B repetem áreas de outros setores, ou seja, são configurações alternativas.
   O significado exato não está no ENR 2.1, então ficaram de fora.
4. **Buraco da TMA-RJ.** Sobre SBRJ acima do FL070 e sobre SBGL acima do FL120, nenhum setor da TMA-RJ cobre o espaço, e quem responde é o ACC-CW 08.
   Pode ser justamente o papel dos setores 03F/04F. Conferir.
5. **Geometria.** Os lados são retos entre os vértices publicados; nenhum dos setores importados tem arco ou trecho de fronteira.
   Na página da A 23-2026, dois vértices da FIR Brasília 02/03 vieram com as células trocadas. O importador escolhe o pareamento de caminho mais curto (função `desembaralhar`).
6. **Frequências: as publicadas** (decisão do idealizador, 09/12/2026), em `data/frequencias_aip.json`. De cada setor
   entra a PRI do indicativo de controle (SAO PAULO/RIO CONTROL, CURITIBA/BRASILIA CENTER); ficam fora FIS, METEORO e
   EMERG. Setor de ACC com duas ou mais PRI (estações diferentes) mostra todas: "124,000/125,350". A FIR Brasília 01AU
   não tem PRI de controle no ENR 2.1; usa a SRY (127,300). A mesma frequência pode servir a mais de um setor (02L/02U).
   Só para treinamento.
7. **Corredor SP-RJ.** O corredor da ponte aérea é um desenho do projeto e não existe na AIP, por isso não entra nesta variante.

## Atualizar

```bash
python3 -I tools/importar_setores_aip.py <ENR 2.1 em texto> "A 23-2026" 2026-11-26
```

O texto se obtém salvando a página e convertendo-a para texto, uma célula por linha.
O importador para com erro se encontrar arco, fronteira ou um trecho que não reconheça; assim nada entra calado.
Testes: `tests/aip_vigente.test.ts`.
