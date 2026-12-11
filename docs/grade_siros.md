# Grade de voos programados (SIROS/ANAC) — tráfego com indicativos reais

Código: `core/grade.ts` (grade → cenário), `ui/grade_ui.ts` (seção do painel), `tools/importar_siros.py`
(gera `data/siros_grade.json`). Teste: `tests/grade.test.ts`. Bench: `tests/bench_grade.ts` →
`tests/ref/bench_grade_siros.txt`.

## Decisão
Idealizador, 11/12/2026: "o objetivo é tornar o simulador 100% próximo do real". A grade entra com os
**indicativos reais** (empresa ICAO + número do voo) e é carregada por dia e hora local/UTC, como o simulador de
torre faz com a grade HOTRAN de SBSP (simulador-twr-mpsa v5.20.0). Isso substitui o item 1 da decisão de
08/12/2026 (`docs/trafego_real_exercicios_pseudopiloto.md` §1.4). O gerador sintético continua disponível no
botão *Tráfego sintético*.

## RPL × SIROS
O pedido falava em "base de RPL". O RPL (plano de voo repetitivo) é do CGNA, traz rota, nível e velocidade, e
**o conteúdo exige acesso autenticado**: o portal do CGNA publica só o calendário. O simulador de torre também não
usa RPL; usa a grade SIROS (está listado como lacuna lá: `docs/LACUNAS.md`, item D1). A grade SIROS traz
indicativo, equipamento, origem, destino e horários de calço (partida e chegada) em UTC, **não rota nem nível**.
Por isso as rotas continuam as ilustrativas do simulador (portões, SID ilustrativa, Point Merge de SBGR, ponte).

## Fonte
- ANAC, SIROS API: `https://sas.anac.gov.br/sas/siros_api/api/voos?dataReferencia=ddmmaaaa` (data no formato
  ddmmaaaa; a API devolve o JSON dentro de uma string). Voos registrados das empresas com outorga (Res. ANAC
  440/2017). Dado público.
- Coordenadas dos aeródromos brasileiros: REDEMET/DECEA, `/aerodromos/?pais=Brasil`. Estrangeiros: ponto
  aproximado por região ICAO, só para a direção de entrada e o cruzamento da área.
- Base embutida: segunda 14/12/2026 (seg–sex), sábado 19/12/2026, domingo 20/12/2026, consulta de 11/12/2026.
  Por dia, cerca de 3.100 voos no Brasil; cerca de 2.400 entram na grade (chegadas, partidas, pares internos e
  ~330 sobrevoos da área).

## Como usar
Painel → *Grade de voos (SIROS/ANAC)*:
1. **Dia:** automático (dia de hoje na hora local), segunda a sexta, sábado ou domingo.
2. **Início:** hora local (UTC−3) ou UTC. Trocar o fuso converte o valor (mesmo instante).
3. **Duração** e **táxi** (saída e chegada).
4. A tabela mostra hora local, UTC, movimento, indicativo, equipamento e origem/destino.
5. *Carregar grade* troca o cenário. A linha de métricas mostra o relógio do exercício (`10:23Z (07:23L)`).

**Atualizar a grade:** baixe a resposta de `api/voos` do dia e use *Importar SIROS*. O perfil sai da data do
arquivo; a grade importada fica só neste navegador (localStorage). Para trocar a base embutida:
```bash
python3 -I tools/importar_siros.py --dia UTIL=v_seg.json --dia SAB=v_sab.json --dia DOM=v_dom.json --coords redemet_aerodromos.json --saida data/siros_grade.json
```
Os arquivos baixados ficam fora do repositório (dados não confiáveis; rodar Python com `-I`).

## Como cada voo vira tráfego
| Classe | Entrada no simulador |
|---|---|
| Partida (origem SBSP, SBGR, SBKP, SBRJ ou SBGL) | decolagem = calço + táxi de saída; saída da SID ilustrativa pelo portão mais próximo da direção do destino |
| Chegada | no portão, em calço − táxi de chegada − tempo portão→pouso medido (`PORTAO_POUSO_MIN`); portão mais próximo da direção da origem |
| SBSP↔SBRJ | ponte aérea pelo corredor |
| Outro par dentro da área | partida; a chegada também, se entrar ≥ 35 min depois da decolagem |
| Sobrevoo (ortodrômica corta a área) | reta pelo ponto mais próximo do centro do CRCEA-SE, 15 min antes; nível semicircular |

Fila: 2 min entre partidas do mesmo aeródromo e entre chegadas do mesmo portão (`ESPACAMENTO_MIN`); quem não
cabe atrasa e o aviso mostra quantos. Os parâmetros estão no catálogo do `docs/manual_tecnico.md`.

## Medições (tests/ref/bench_grade_siros.txt)
Segunda, 10:00 UTC, 60 min: 113 voos (47 chegadas, 54 partidas, 4 pontes, 8 sobrevoos), até 44 aeronaves
simultâneas; passo do motor com mediana de 0,29 ms (gerador sintético n=60: 0,32 ms). Sem controle humano, os
pares com perda de separação caem de 66 para 22 com o espaçamento de 2 min.

## Limites (conhecidos)
- **A área começa vazia:** quem já estaria no ar antes do início não aparece. Comece 20–30 min antes do período
  de interesse.
- **Uma pista em uso por aeródromo** (`PISTAS_EM_USO`): SBGR com duas pistas fica com a fila de partidas mais
  lenta que a real (54 das 60 partidas da hora de pico entram na janela).
- **Sobrevoos:** só voos de empresas com outorga no Brasil (uma ponta no Brasil). Sobrevoos estrangeiros sem pouso
  no Brasil não estão no SIROS. Os outros aeródromos da área (SBJD, SBMT, SBSJ…) só entram como origem ou destino
  de sobrevoo.
- **Horário programado, não realizado:** atrasos e cancelamentos do dia não entram (o VRA tem o realizado).
- Rotas e níveis são os ilustrativos do simulador. Não usar para operação.

## Espaço aéreo ao carregar a grade (11/12/2026)

**Carregar grade** sempre muda para os setores da **AIP vigente** (ENR 2.1).

O problema: depois de um cenário pronto (FO-xx), o espaço ficava no modelo "padrão" didático, que mostra só "ACC-CW (parte)" e "ACC-BS (parte)", e a grade herdava esse modelo. Agora a grade, que é tráfego real, usa os setores reais.

Teste no navegador: FO-01-1 e depois a grade. Antes ficava no espaço "padrao"; agora fica em "aip-vigente", sem erros.
