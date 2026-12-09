# Bloco básico ATM002 — valores estimados e vetoração (`basico.html`)

Página própria, ao lado do simulador e da ficha. Abre pelo painel do simulador (**Ficha de instrução →
Bloco básico ATM002**) ou direto em `./basico.html`. Cobre o Bloco A do módulo de avaliação
(`docs/modulo_avaliacao_atco.md` §3) e a unidade 2.2 (valores estimados) do ICEA ATM002.

> Evidência formativa. Nenhum número reprova sozinho; a decisão é do instrutor (módulo, seção 0).
> Itens, fixos e indicativos são **fictícios**. Limiares: conferir edição vigente do ATM002.

## Exercícios
| Tipo | O que aparece | Pergunta | Classificação (ATM002, `docs/atm002_atm015.md` §3.1) |
|---|---|---|---|
| A1 Proa estimada | alvo com 5 pontos de histórico | proa magnética | N1 < 5° · N2 5–10° · N3 ≥ 10° (menor ângulo: 355 × 002 = 7°) |
| A2 Distância estimada | dois alvos A e B (metade até 15 NM, metade acima) | distância em NM | até 15 NM: N1 < 2 · N2 2–4 · N3 ≥ 4; acima: N1 < 3 · N2 3–6 · N3 ≥ 6 |
| A3 Rumo de aerovia | segmento entre dois fixos sem nome, seta de sentido | rumo magnético | igual à proa |
| Velocidade estimada | alvo com histórico a cada 30 s | velocidade no solo (kt) | N1 ≤ 10% · N2 10–20% · N3 > 20% |
| ETO | alvo (velocidade no rótulo) aproado a um fixo | minutos até o fixo | N1 < 1 · N2 1–2 · N3 ≥ 3 min; **2–3 min: o manual não define faixa** → N2 com aviso, decide o instrutor |
| A4 Vídeo-mapa mental | 6 fixos com nome por 20 s; depois somem | clicar onde fica o fixo pedido | só o erro em NM (o ATM002 não dá limiar para este item) |
| A5 Rosa dos ventos | 4 ou 8 aeronaves a 30 ou 50 NM, gates no lado oposto | vetorar todas ao gate sem perder separação | sucesso, menor separação, instruções/aeronave (≤ 2 ideal, ≤ 3 aceitável) e ângulo de cada curva: N1 < 30° · N2 30–45° · N3 > 45° |

Tela do exercício: norte magnético em cima, anéis a cada 10 NM, alcance 60 NM. Toda proa e rumo são magnéticos.

## Como usar
1. Escolher o tipo, o número de itens e a **semente**. A mesma semente gera os mesmos itens para toda a turma
   (comparação justa entre alunos e entre sessões).
2. **Iniciar.** Responder no campo e Enter; a correção aparece na hora (valor real, erro, N1/N2/N3).
3. A5: clicar na aeronave, digitar a proa (3 dígitos, ex.: `090`) ou a curva (`D30`, `E20`) e Enter, ou
   **Direto ao gate**. Ritmo 1×, 4×, 8× ou 16×. **Encerrar** fecha antes do fim (marcado no resultado).
4. O resultado **acumula** todos os exercícios da página até **Limpar resultados**.
5. **Exportar evidências** gera o JSON que a ficha (`ficha.html` → Importar arquivo de evidências) lê:
   uma linha por tipo (itens, N1/N2/N3, erro médio), a contagem de N3 e as linhas do A5. Sem dado pessoal.
6. Na ficha, modelo **ATM002 — valores estimados e vetoração**, o instrutor marca os itens com base nessas linhas.

Regra do curso: 4 ou mais N3 no exercício = objetivo não atingido (exercícios 0044/0045). A página mostra o
aviso como **indicativo**.

## Código e testes
- `training/basico.ts`: limiares, geração reproduzível de itens (mulberry32), correção, resumo e evidência.
- `training/a5_rosa.ts`: `iniciarA5`, `passoA5`, `instruirA5`, `resultadoA5` — o mesmo passo da simulação em lote,
  na mesma ordem da referência `tests/ref/rosa_ref.py` (o teste de aceite continua passando).
- `ui/basico_app.ts`, `basico.html`: tela. A tela do exercício é própria (anéis e alvos simples), porque o
  bloco básico não usa espaço aéreo nem tráfego do simulador; o motor de movimento é o mesmo (`core/sim.ts`).
- `tests/basico.test.ts`: limiares nas bordas, reprodutibilidade, ETO = distância/velocidade, leitura pela
  ficha e A5 em passos = A5 em lote.

## Limites
- O ATM002 mede estimativas na tela real do curso (SAGITARIO); aqui a tela é simplificada.
- Itens de separação lateral e longitudinal no gate (também do ATM002) ainda não têm exercício próprio:
  entram pelo A5 (menor separação) e pelos cenários FO do simulador.
- Fraseologia não é avaliada nesta página.
