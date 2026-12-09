# Variante "TMA-SP anos 2000" (reconstrução ilustrativa)

Pedido do idealizador em 08/12/2026: oferecer uma simulação da TMA-SP como era nos anos 2000, para convidar
controladores que trabalharam muitos anos no APP-SP. O contorno da época "parecia um boneco de neve".

## Situação: RECONSTRUÇÃO, não limite oficial

- Não achei em fonte aberta nem a carta da época nem a setorização interna do APP-SP. O que a pesquisa encontrou
  (08/12/2026, busca web) foi só a reestruturação TMA-SP Neo, em vigor desde 20/05/2021 (AIC N 16/21), e as
  cartas visuais atuais no AISWEB.
- Por isso a geometria é **esboço de projeto**. Ela deve ser trocada pela carta da época (AIP ENR 2.1 ou ARC
  de 2000–2008) e pela divisão de setores validada pelos controladores da época.
- A setorização interna (S1–S5, VFR) vinha do modelo operacional do APP-SP, e esse documento pode ter sido
  reservado. Se for, desenhar a partir do relato dos controladores e manter a marca de ilustrativo.

## Desenho atual (tools/gerar_tma_sp_2000.py → data/variantes/tma_sp_2000.geojson)

| Setor | Órgão no simulador | Volume | Faixa |
|---|---|---|---|
| Contorno | — | 2 círculos sobrepostos: corpo de 40 NM entre SBSP e SBGR; cabeça de 25 NM ao norte, cobrindo SBKP | solo–FL195 |
| S1 alimentação sul | `APP-SP S1` | contorno ao sul da latitude de SBGR | 1.500–13.500 ft |
| S2 alimentação norte | `APP-SP S2` | contorno ao norte da latitude de SBGR | 1.500–13.500 ft |
| S3 transição e saída | `APP-SP S3` | todo o contorno; recebe a delegação do corredor SP-RJ dada ao "APP-SP" | 13.500 ft–FL195 |
| S4 final Guarulhos | `APP-SP S4` | 12 NM em SBGR, cortado pela mediatriz SBSP–SBGR | solo–6.000 ft |
| S5 final São Paulo | `APP-SP S5` | 12 NM em SBSP, cortado pela mediatriz | solo–6.000 ft |
| VFR | `APP-SP VFR` | todo o contorno, fora das finais | solo–1.500 ft |

Prioridade quando os volumes se sobrepõem: finais (60) > S3 (50) > S1/S2 (40) > VFR (35) > ACC (10).

## Uso

- Painel → **Espaço aéreo** → "TMA-SP anos 2000". A lista **Posição** passa a mostrar S1–S5 e VFR. Também pela
  URL: `?espaco=tma-sp-2000`.
- O aluno opera uma posição. As outras são automáticas, como no espaço padrão.
- Os cenários prontos (FO-01…) voltam ao espaço padrão, porque foram desenhados nele.

## Limitações conhecidas

1. **Uma posição humana por vez.** Para os seis setores com controladores ao mesmo tempo, faltam várias telas de
   controlador no mesmo motor, como a estação do pseudopiloto já faz.
2. **Não há tráfego VFR.** A posição VFR fica vazia, e os corredores visuais não estão desenhados.
3. **Finais em círculo.** As finais não seguem a trajetória de aproximação. Exemplo: a final 10L de SBGR passa
   perto de SBSP, e a chegada passa do S5 para o S4 (o teste do motor mostrou 8 transferências S5→S4 em 30 min).
   Com a carta e o relato da época, desenhar as finais pela trajetória.
4. **Rotas, fixos e pistas são os do espaço padrão** (Fase 1), não os da época. As frequências de S1–S5 e VFR são as
   da época, informadas pelo idealizador (09/12/2026; a conferir com documento da época).

## A pedir aos controladores da época

- Carta ou foto do contorno, com o ano.
- Divisão dos setores (esboço à mão serve) e faixas de altitude.
- Frequência de cada setor (a AIP da época listava as frequências do APP-SP).
- Pistas em uso típicas e principais fixos de entrada e saída.
