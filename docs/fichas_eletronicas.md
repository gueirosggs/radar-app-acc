# Fichas eletrônicas de acompanhamento e avaliação (tablet)

Página: `ficha.html` (no artefato e no build, ao lado do simulador). Código: `training/fichas.ts` (modelos,
pontuação, CSV), `ui/ficha_app.ts` (tela), `assessment/evidencias.ts` e `ui/ficha_painel.ts` (elo com o
simulador). Teste: `tests/fichas.test.ts`. Parâmetros: `docs/manual_tecnico.md` §7.

## Para que serve
O instrutor acompanha o aluno no tablet durante o exercício, no lugar da ficha de papel:
- registra **intervenções** com um toque, com a hora do cronômetro do exercício e, se quiser, a competência —
  é o indicador principal do estágio (módulo, seção 5: intervenções por hora, por tipo e por competência);
- marca o nível de cada item e escreve o comportamento observado;
- importa as **evidências do simulador** (contagens do log);
- escreve o parecer e registra a ciência do aluno;
- exporta JSON, CSV (planilha) e imprime/gera PDF.

## Modelos
| Modelo | Uso | Escala | Itens | Fonte |
|---|---|---|---|---|
| Acompanhamento por competência | formativa | N1/N2/N3/NO | 10 unidades CBTA | Doc 9868 3ª ed.; escala do ATM002 |
| ATM002 — valores estimados e vetoração | formativa | N1/N2/N3/NO | 9 parâmetros com os limiares do curso | ICEA ATM002 (`docs/atm002_atm015.md` §3.1) |
| Prática ACC/APP — escala A–E | somativa | A=7 … E=0 | 10 unidades CBTA, peso editável | ficha da prática integrada ATM015 |

- Nota (A–E) = Σ(valor × peso) ÷ Σ(7 × peso) dos itens observados; conceito pelas faixas da Sistemática
  ATM015 2022. **Indicativo**: quem decide é o instrutor, pela sistemática do curso e pela ICA 100-18.
- Escala N: sem nota; conta os N3 e avisa quando há 4 ou mais (regra dos exercícios 0044/0045).
- Itens e pesos oficiais das fichas FAI (anexos A–AA da Sistemática) **não foram lidos**: os itens são as
  unidades CBTA e os pesos começam em 1. Quando o idealizador enviar os anexos, entram como modelos novos.

## Uso no tablet
1. Abrir `ficha.html` (no simulador: painel → *Ficha de instrução* → *Abrir ficha*). Depois de aberta, funciona
   sem rede.
2. *Nova ficha* → escolher o modelo → códigos do aluno e do instrutor, exercício do catálogo e console.
3. *Iniciar* o cronômetro (ou tocar a primeira intervenção, que o inicia).
4. Durante o exercício: competência (opcional) → tipo da intervenção. *Desfazer a última* corrige toque errado.
5. Marcar os itens; escrever o comportamento observado.
6. No simulador: *Exportar evidências* → no tablet: *Importar arquivo de evidências*.
7. Parecer, ciência do aluno, *Concluir ficha*. *Exportar JSON/CSV* ou *Imprimir / PDF*.

## Dados e privacidade
- Só **códigos** (ex.: AL-023, INS07). A ficha recusa espaço (nome), 11 dígitos (CPF), 7 dígitos (SARAM) e "@".
  Nome e contato ficam no cadastro do curso (regra F4: dados pessoais em serviço separado).
- As fichas ficam **no tablet** (armazenamento local do navegador). Nada vai para servidor. Limpar os dados
  do navegador apaga as fichas: exportar ao fim de cada sessão (*Exportar todas*).
- O arquivo de evidências traz só contagens, sem indicativos.

## Elo com o simulador
| Hoje | Fase 2 |
|---|---|
| Arquivo JSON de evidências (simulador → tablet) | servidor WebSocket: evidências ao vivo e ficha ligada ao exercício em curso |
| Exercício escolhido do catálogo à mão | exercício e console vêm do simulador |

## Projeto da tela
Alvos de toque ≥ 48 px (WCAG 2.2 SC 2.5.5 pede 44 px; Material 48 dp); fundo claro (papel) para leitura em
sala; cores de nível sempre com o rótulo escrito (N1/N2/N3, A–E), nunca só a cor; barra fixa com aluno,
cronômetro e botão *Pausar*. Testado em viewport de iPad (Playwright), sem erros na página.
