# Demanda a partir do VRA/SIROS (ANAC)

Código: `core/demanda.ts` (leitura e perfil), `ui/demanda_ui.ts` (seção do painel), `tools/importar_demanda.ts`
(linha de comando). Teste: `tests/demanda.test.ts` (arquivo **fictício**).

## Regra
Decisão do idealizador (08/12/2026): o arquivo entra só como **densidade e mistura** — voos por hora em cada
aeródromo, ponte aérea e tipos. Nenhum indicativo, empresa ou número de voo sai do importador; o cenário
continua com indicativos fictícios (`SIM`, `TRN`, `EXR`, `CRX`). Desde 11/12/2026 há outro caminho, com
indicativos reais e voo a voo: a grade SIROS (`docs/grade_siros.md`).

## Fontes
| Arquivo | O que é | Onde |
|---|---|---|
| VRA (Voo Regular Ativo) | voos realizados, com horário previsto e real e situação (realizado/cancelado) | dados abertos da ANAC, "Voos e operações aéreas" |
| SIROS / HOTRAN | voos registrados (vigentes e a vigorar), em UTC | https://siros.anac.gov.br/ e "Bases de Registros de Serviços Aéreos" |

**Não conferido nesta sessão:** os nomes exatos das colunas e o fuso dos horários do VRA. O portal da ANAC
respondeu com desafio anti-robô e o SIROS está fora da rede do ambiente. Por isso:
- as colunas são achadas por apelido, sem acento e sem caixa (`APELIDOS` em `core/demanda.ts`): origem,
  destino, partida/chegada prevista e real, equipamento, situação; colunas descritivas (nome do aeroporto) são
  ignoradas;
- o fuso do arquivo é escolha do instrutor (UTC ou Brasília). Conferir no dicionário de dados.
Se o cabeçalho não casar, o importador mostra o cabeçalho lido; basta acrescentar o apelido.

## Como usar
**No painel:** seção *Demanda (VRA/SIROS)* → escolher o CSV → conferir janela (padrão: segunda, 10–12 UTC,
decisão do idealizador) e fuso → *Aplicar ao cenário*. *Mistura padrão* volta ao gerador fixo. *Baixar perfil*
salva o JSON agregado. O arquivo não sai do navegador.

**Na linha de comando:**
```bash
npm run demanda -- dados/VRA_2026_11.csv --dia 1 --ini 10 --fim 12 --fuso 0 --saida data/demanda_pico.json
```

## Cálculo
1. Linha cancelada (situação "cancelado"/"não realizado") não conta.
2. Horário: o real, se existir; senão, o previsto.
3. **Ponte** (SBSP↔SBRJ): conta pela partida. **Chegada:** destino na lista, chegada na janela. **Partida:**
   origem na lista, partida na janela; gerada pela SID ilustrativa (`docs/plano_de_voo.md` §1.1).
4. Taxa = voos ÷ dias distintos com voo na janela ÷ horas da janela.
5. Tipo: equipamento → designador ICAO e esteira (tabela `TIPOS_CONHECIDOS`, Doc 8643 — conferir edição
   vigente; aceita também códigos IATA comuns). Desconhecidos ficam fora da mistura e aparecem no aviso.
6. **Aeronaves simultâneas por fluxo = taxa × tempo médio na rota simulada** (Lei de Little, L = λW; Little,
   1961, *Operations Research* 9(3):383–387). Como o simulador mantém o número constante e recria quem termina,
   o fluxo resultante fica na taxa do arquivo.
7. Sobrevoos: 40% de `n`, **não derivados do arquivo** (o cruzamento exige a base nacional e as coordenadas de
   todos os aeródromos — próximo passo).

## Limites
- A rota simulada começa no portão a 45 NM; W é esse tempo, não o tempo real na TMA.
- Chegada de outro aeródromo da área (ex.: SBGR→SBGL) vira chegada comum no destino.
- Entrada pelo portão é sorteada; a direção da origem ainda não é usada (também depende das coordenadas
  nacionais).
