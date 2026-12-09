# Setorização ilustrativa dos órgãos e frequências fictícias

Pedido do idealizador em 08/12/2026: separar o APP-SP, o ACC-CW e o ACC-BS por setor, cada setor com sua
frequência.

## Situação: ILUSTRATIVO

- A divisão interna real dos órgãos está no modelo operacional de cada um, que pode ser de acesso reservado. Ela
  não entra neste repositório público (regra "nenhum dado operacional restrito").
- A divisão abaixo é geométrica e é escolha de projeto, feita sobre os polígonos ilustrativos da Fase 1.
- **As frequências são fictícias.** Não são as da AIP Brasil e não devem ser usadas em operação. Ficam em
  `data/frequencias_ilustrativas.json`, todas na faixa VHF aeronáutica de 118,000 a 136,975 MHz (Anexo 10, Vol. V;
  conferir edição vigente), com canais de 25 kHz e sem 121,500 (emergência).

## Espaço "Setorizado" (tools/gerar_setorizacao_ilustrativa.py → data/variantes/setorizado.geojson)

| Setor | Volume | Faixa | Freq. (fictícia) |
|---|---|---|---|
| APP-SP 1 (final) | 20 NM no meio de SBSP–SBGR | solo–7.000 ft | 119,825 |
| APP-SP 2 (norte) | resto do APP-SP ao norte desse meio | solo–FL145 | 120,450 |
| APP-SP 3 (sul) | resto ao sul | solo–FL145 | 121,075 |
| APP-SP 4 (alto) | todo o APP-SP | FL145–FL195 | 122,125 |
| ACC-CW 1 / 2 | a oeste de 45°W: baixo / alto | solo–FL245 / FL245–FL600 | 124,175 / 125,425 |
| ACC-CW 3 / 4 | a leste de 45°W: baixo / alto | idem | 126,325 / 127,675 |
| ACC-BS 1 / 2 / 3 / 4 | mesma divisão | idem | 128,175 / 129,275 / 130,425 / 131,575 |
| APP-RJ | sem divisão (não pedida) | solo–FL195 | 119,500 |

- O corredor SP-RJ, quando fica com o titular (ACC-CW), vai para o ACC-CW 3. Quando é delegado ao APP-SP, vai para o
  APP-SP 2. É escolha de projeto (`apelidos` em `ESPACOS`).
- A variante TMA-SP 2000 (`docs/variante_tma_sp_2000.md`) usa as frequências da época informadas pelo idealizador
  (09/12/2026, de memória operacional; a conferir): S1 134,900, S2 133,850, S3 135,750, S4 125,750, S5 132,100, VFR 129,500.
- A variante AIP vigente usa as frequências PUBLICADAS (`docs/setorizacao_aip.md`).

## Onde a frequência aparece

- Lista **Posição** do painel e cabeçalho das strips: "ACC-CW 3 (126,325)".
- Bloco de handoff: comunicação e próximo setor com a frequência. O botão "Transferir comunicação → 126,325" mostra a
  frequência a falar.
- Linha do tempo: "comunicação transferida ACC-CW 1 → ACC-CW 3 (126,325)".
- Estação do pseudopiloto: posição do console com a frequência.

## Uso e limites

- Painel → **Espaço aéreo** → "Setorizado". O aluno opera um setor e os demais setores são automáticos.
- Os cenários prontos (FO-01…) usam o espaço padrão, com um console por órgão, porque foram desenhados nele.
- Para trocar pela setorização real, é preciso dado público ou liberação formal do órgão. Também se pode manter um
  desenho ilustrativo que reproduza a lógica real: quais setores existem, faixas e fluxos.
