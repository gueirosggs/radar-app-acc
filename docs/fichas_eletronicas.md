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
| **Avaliação prática de ATCO (PAELS)** — primeiro da lista | somativa | O/B/R/NS/NA | 48 itens em 11 áreas (A–K) | CIRCEA 100-51/2019, Anexo C — conferir edição vigente |
| Acompanhamento por competência | formativa | N1/N2/N3/NO | 10 unidades CBTA | Doc 9868 3ª ed.; escala do ATM002 |
| ATM002 — valores estimados e vetoração | formativa | N1/N2/N3/NO | 9 parâmetros com os limiares do curso | ICEA ATM002 (`docs/atm002_atm015.md` §3.1) |
| Prática ACC/APP — escala A–E | somativa | A=7 … E=0 | 10 unidades CBTA, peso editável | ficha da prática integrada ATM015 |

### Ficha do PAELS (CIRCEA 100-51/2019, Anexo C)
O PAELS (ICA 100-42) avalia os ATCO de APP com a "Ficha de Avaliação Prática de ATCO" do Anexo C da CIRCEA
100-51 (o relatório do APP-SP de 2025 diz isso textualmente); as TWR usam a CIRCEA 100-52. A ficha eletrônica
reproduz a estrutura, não o texto integral da norma (o PDF fica fora do repositório):

- **Cabeçalho:** código do avaliado e do avaliador (nunca nomes, regra F4), finalidade, órgão/setor, local, data.
- **Áreas:** A Legislação · B Domínio espacial e uso dos meios · C Organização · D Coordenação · E Comunicação oral ·
  F Informações ATS · G Planejamento · H Controle do tráfego · I Emergência e degradação · J Vigilância ATS ·
  K Avaliação comportamental. Itens e códigos em `ITENS_ANEXO_C` (`training/fichas.ts`).
- **Conceitos:** O (eficiente, sem intervenção) · B (poucos erros, corrigidos após orientação) · R (orientação frequente,
  segurança mantida) · NS (compromete segurança ou fluidez mesmo com orientação) · NA (não avaliado). Resumo do padrão
  das "Instruções de Preenchimento"; o descritor completo de cada área está na norma.
- **Rendimento:** R = (4·No + 2·Nb + Nr) ÷ N + 6, N = itens avaliados (total − NA). Tudo O = 10, tudo B = 8, tudo R = 7,
  tudo NS = 6 (`rendimentoAnexoC`; fórmula conferida na página do PDF).
- **NS em estágio:** a ficha avisa que o rendimento é registrado como "NC – Não Calculado" (item 3.3.5); o número
  continua visível para o avaliador. A ficha calcula a partir dos conceitos que o avaliador marcou: é evidência e
  conta, não decisão (princípio do módulo).
- **Rodapé:** total de itens avaliados, tempos avaliados (posição controle e assistente, em minutos), rendimento e
  comentários do avaliador. As assinaturas ficam no papel ou no sistema do órgão.
- **Ligação com o CBTA:** cada item tem uma competência do Doc 9868 só para cruzar com as intervenções. É aproximação
  do projeto, **a validar com a DO-ATM**.

### Desenho do exercício (coluna à direita)
A partir de 1000 px de largura, a ficha fica à esquerda e o desenho à direita (fixo ao rolar); em tela menor ele vem
antes da ficha. Mostra os setores da AIP vigente (ENR 2.1, A 23-2026) com o console avaliado em âmbar (órgão inteiro,
um setor ou vários com " + "), os demais setores do órgão em cinza, aeródromos, costa ilustrativa, escala em NM e
a descrição do exercício do catálogo (`ui/ficha_desenho.ts`).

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
