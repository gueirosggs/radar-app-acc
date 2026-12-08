# Desempenho das aeronaves e atmosfera (passo 2 do estudo)

Implementa o item 2 da ordem do `docs/estudo_ihm_desempenho_pseudopiloto.md`: atmosfera ISA, CAS/TAS/Mach,
vento e um `ModeloDesempenho` com o OpenAP como provedor padrão (decisão do idealizador, 08/12/2026).

## Arquivos

| Arquivo | Papel |
|---|---|
| `core/atmosfera.ts` | ISA até 20 km, CAS↔TAS (escoamento compressível), Mach↔TAS, crossover CAS/Mach, componente de vento, razão de curva |
| `core/desempenho.ts` | interface `ModeloDesempenho`, `ProvedorOpenAP`, perfis genéricos de turboélice, programa de velocidade, razão vertical por faixa, nível no teto |
| `public/openap/wrap.json` | subconjunto dos dados do OpenAP 2.6.2 (WRAP + limites do tipo) para os 7 jatos do cenário |
| `public/openap/LICENSE` | texto da GPL-3.0 (licença da pasta de dados do OpenAP) |
| `tools/gerar_openap.py` | gera o `wrap.json` a partir da pasta `openap/data` do pacote (só biblioteca padrão) |
| `tests/setup.ts` + `vitest.config.ts` | nos testes, lê o `wrap.json` do disco e define o OpenAP como padrão |
| `tests/desempenho.test.ts` | 20 testes: ISA, conversões, curva, vento, perfis e cenário |

## Licença dos dados e carregamento à parte

O **código** do OpenAP é LGPL-3.0, mas a **pasta de dados** (`openap/data/LICENSE`) é **GPL-3.0**. O
`public/openap/wrap.json` é obra derivada desses dados e segue a GPL-3.0; o texto vai junto em
`public/openap/LICENSE`.

Decisão do idealizador (08/12/2026, opção b): os dados **não são embutidos** no pacote JavaScript.
- O Vite copia `public/openap/` para `dist/openap/` sem processar.
- A página chama `carregarOpenAP()` (`core/desempenho.ts`) antes de criar a simulação. Se o arquivo não
  carregar, o painel mostra o erro e a simulação não começa: não há desempenho inventado como reserva.
- O núcleo não importa o JSON: `Simulacao` usa `cfg.modelo` ou o padrão de `definirDesempenhoPadrao()`.
- O pacote caiu de 71,4 kB para 58,4 kB (o restante é código).

O BADA não entra no repositório em nenhuma hipótese (a licença proíbe redistribuir e exibir na web). Um
provedor BADA futuro lerá os arquivos da licença localmente, pela mesma interface.

## Modelo

1. **Fase de voo:** subida ou descida se o alvo vertical difere mais de 50 ft; senão cruzeiro. Última perna
   de chegada (8 NM → cabeceira) = aproximação.
2. **Velocidade programada (CAS/Mach):**
   - subida: CAS constante do WRAP (`cl_v_cas_const`) e Mach (`cl_v_mach_const`);
   - cruzeiro: a mesma CAS abaixo do crossover e o Mach médio de cruzeiro (`cr_v_mach_mean`) acima;
   - descida: `de_v_mach_const` e `de_v_cas_const`;
   - aproximação: `fa_va_avg`.
   - Limites, nesta ordem: 250 kt abaixo do FL100, restrição do fixo (`Fixo.kt`, CAS), velocidade instruída
     (CAS), VMO e MMO do tipo.
3. **TAS** = menor entre a TAS da CAS e a TAS do Mach na altitude atual (acima do crossover manda o Mach).
4. **GS** = TAS + componente do vento ao longo da proa. A deriva lateral não é modelada na F1.
5. **Razão vertical:** nominal = `opt` do WRAP na faixa (abaixo do crossover CAS, CAS constante, Mach
   constante); máxima = extremo da faixa do WRAP. A guiagem automática usa a razão que chega no nível
   do fixo, entre 300 ft/min e a máxima. Instrução de nível usa a nominal.
6. **Razão de curva:** ω = g·tan 25° / TAS, limitada a 3°/s. Dá ≈ 2,0°/s a 250 kt e ≈ 1,1°/s a 450 kt.
7. **Teto:** nível instruído acima do teto do tipo vira o teto e é registrado na linha do tempo. Rota
   acima do teto (ex.: turboélice sorteado para sobrevoo no FL370) desce ao maior nível do mesmo sentido.

O A5 (rosa dos ventos) não usa o cenário: continua no motor `core/sim.ts` a 3°/s, idêntico à referência
`tests/ref/rosa_ref.py` (testes do A5 sem alteração e passando).

## Regras numéricas e fontes (conferir edição vigente)

| Regra | Valor | Fonte |
|---|---|---|
| Constantes ISA | T0 288,15 K; p0 101.325 Pa; ρ0 1,225 kg/m³; a0 340,294 m/s; −0,0065 K/m até 11 km; 216,65 K acima | ICAO Doc 7488/3 |
| Conversão CAS/TAS e Mach | escoamento compressível isentrópico, κ = 1,4 | BADA 3 User Manual, seção 3.1 (só as fórmulas) |
| Limite abaixo do FL100 | 250 kt IAS | ICA 100-12 / ICAO Anexo 11, Apêndice 4 |
| Inclinação para curva | 25°, máx. 3°/s (curva padrão) | ICAO Doc 8168, Vol. I (valor de projeto usual) |
| Velocidades e razões dos jatos | `opt`, `min`, `max` do WRAP | OpenAP 2.6.2; Sun, Ellerbroek & Hoekstra, Transp. Res. Part C, 2019 |
| Teto, VMO, MMO dos jatos | `ceiling`, `vmo`, `mmo` | OpenAP 2.6.2, `data/aircraft/*.yml` |
| AT76 e C208 | perfis genéricos | **estimados** (valor de projeto); conferir fichas ATR 72-600 e Cessna 208 |

### Mapeamento de tipos

| Tipo do cenário | Dados | Observação |
|---|---|---|
| A320, B738, A321, B763, B77W, A332 | WRAP do próprio tipo | — |
| E195 | WRAP do E190 | sinônimo do próprio OpenAP, mesma família |
| AT76 | genérico turboélice | o OpenAP mapeia AT76 → E190 (jato): **não usado**, não representa um turboélice |
| C208 | genérico monomotor | sem dado no OpenAP |
| outro | A320, marcado "sem dados" | aparece no painel como estimado |

## Que velocidade cada tela mostra (decisão do idealizador, 08/12/2026)
| Tela | Mostra | Por quê |
|---|---|---|
| Controlador (etiqueta e painel da aeronave) | **GS** — velocidade no solo | é o que o radar mede (deslocamento entre varreduras) |
| Estação do pseudopiloto | **IAS e Mach** | é o que o piloto lê no painel do avião |

O motor voa como o avião: a velocidade comandada é IAS (tratada como CAS, sem erro de instrumento e de
posição) ou Mach; a TAS sai da atmosfera ISA na altitude (pressão, temperatura e densidade); a GS é a TAS
mais o vento. Por isso a mesma IAS dá TAS maior quanto mais alto.

A regra prática de **+2% de TAS sobre a IAS a cada 1.000 ft** (FAA, *Pilot's Handbook of Aeronautical
Knowledge*, FAA-H-8083-25 — conferir edição vigente) é aproximação de cabeça. O simulador usa a fórmula ISA,
mais exata. Comparação (CAS → TAS, ISA sem vento):

| CAS e altitude | TAS ISA | Regra 2%/1.000 ft |
|---|---|---|
| 250 kt, 5.000 ft | 268 (+7%) | 275 (+10%) |
| 250 kt, 10.000 ft | 289 (+15%) | 300 (+20%) |
| 280 kt, FL200 | 375 (+34%) | 392 (+40%) |
| 280 kt, FL300 | 437 (+56%) | 448 (+60%) |
| 280 kt, FL350 | 473 (+69%), M0,82 | 476 (+70%) |

A regra superestima a TAS em até ~5 pontos percentuais abaixo do FL300 e fica próxima acima dele.

## Painel

Com a aeronave selecionada: TAS, CAS, Mach, razão vertical, razão de curva, velocidade instruída e a fonte
do desempenho (com "estimado" quando for o caso) e o teto. A velocidade instruída passa a ser **IAS/CAS**
(campo "kt IAS"), como na fraseologia; a etiqueta continua mostrando a GS.

## Medição (antes × depois)

Valores INDICATIVOS (container, Chromium headless, sem GPU). Antes: `tests/ref/bench_fps_tema_iluminada.txt`.
Depois: `tests/ref/bench_desempenho_depois.txt`.

| Medida (150 aeronaves) | Antes | Depois |
|---|---|---|
| Tick do núcleo (bench_core) | mediana 2,1 ms | mediana 1,9 ms, p95 2,9 ms |
| Passo de 1 s do motor (cenário) | mediana 3,4 ms, p95 4,0 ms | mediana 3,6 ms, p95 4,1 ms |
| fps | 61 | 61 (mín. 60) |
| Pior quadro, 300 aeronaves | ≈ 17,9 ms | ≈ 18,4 ms (acima de 16,7 ms; fps mín. 60) |

Custo do modelo de desempenho no passo: ≈ +0,2 ms com 150 aeronaves (dentro da variação do container).

## Limitações

- Vento uniforme (um vetor para toda a área e altitude); sem deriva lateral.
- Sem desvio de temperatura (ISA+0) e sem massa: as razões vêm de médias observadas (WRAP), não de energia total.
- Aceleração longitudinal fixa em 1 kt/s (motor F1).
- Perfis de turboélice estimados.
