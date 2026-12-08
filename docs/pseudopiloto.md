# Estação do pseudopiloto (modo A)

Código: `core/pseudopiloto.ts` (distribuição, estado, validação), `ui/estacao_piloto.ts` (transporte e tela),
`main.ts` (escolha do modo pela URL). Teste: `tests/pseudopiloto.test.ts`.

## Como usar
1. Na página do controlador, escolha o console (APP-SP, ACC-xx…).
2. Na seção **Pseudopiloto** do painel, escolha o número de posições (1 a 5).
3. Clique em **Abrir estação** (abre `…/#pseudopiloto` em outra aba) ou expanda **Estação nesta página**.
4. Na estação, escolha a posição (P1, P2…). Aparecem as aeronaves dela.
5. Clique numa aeronave (ou ↑/↓) e digite o comando: `P270D N150`. Com outra aeronave, digite o indicativo
   antes: `SIM110 V250`. Gramática completa: `docs/plano_de_voo.md`, seção 2.

## Regras
| Regra | Valor | Origem |
|---|---|---|
| Aeronaves por posição | até 6; o excedente vai para a lista `EXC` | decisão do idealizador (08/12/2026) |
| Quem aparece | só aeronaves na frequência do console (`comunicacao === operador`) | é o que o pseudopiloto ouviria no rádio |
| Distribuição | estável: a aeronave fica na mesma posição enquanto estiver na frequência; a nova vai para a posição com menos aeronaves | evita troca de piloto no meio do voo |
| Permissão | a posição comanda só as suas aeronaves e as `EXC` | evita dois pilotos na mesma aeronave |
| Validação | a linha inteira é conferida antes de executar; erro não executa nada | mesmo interpretador do console (`core/comandos.ts`) |
| Registro | autor `PP-<posição>` e hora no log de eventos | permite medir o tempo entre a fala do controlador e a execução |

## Arquitetura
- A página do controlador é a **mestre**: só ela roda a simulação. Publica o estado das posições 1 vez por
  segundo e executa os comandos recebidos.
- Transporte: `BroadcastChannel('radar-app-acc/pseudopiloto')` entre abas do **mesmo navegador**; dentro da
  mesma página, um transporte local (sem canal).
- Mensagens: `comando {posicao, texto, selecionada, n}` e `ola` (estação → mestre); `estado` e
  `resposta {posicao, n, ok, textos}` (mestre → estação).
- A estação mostra "sem conexão" se não recebe estado por 3 s.

## Limites conhecidos
- **Outra máquina:** BroadcastChannel não sai do navegador. Para pseudopiloto em outro computador é preciso um
  servidor WebSocket (Fase 2), com a mesma mensagem.
- **Artefato publicado:** a página roda numa moldura isolada; a aba nova pode não compartilhar o canal. Use a
  estação dentro da página (`Estação nesta página`).
- Voz só para os pedidos do piloto (seção abaixo), pela síntese do navegador. O controlador fala na sala ou no rádio real. Modos B (texto com IA) e C (voz) ficam para os passos 6 e 8
  do estudo.

## Pedidos do piloto (fala)

Nos roteiros com `pedido` (FO-06-3 e FO-06-4, `docs/cenarios_prontos.md`; tipos: nível, desvio por tempo, direto a fixo, descida antecipada), a aeronave "quer" algo numa hora marcada.
O pedido aparece no cartão da aeronave, na estação da posição dona, como **FALAR**, com a frase escrita.

| Botão | O que faz |
|---|---|
| Ouvir | lê a frase em voz alta (síntese de voz do navegador, pt-BR; ensaio, não confirma) |
| Falado | confirma que o pseudopiloto falou na frequência: o pedido entra na linha do tempo do controlador (`PP-<posição>`) |
| Voz automática | fala sozinha cada pedido novo das minhas aeronaves e confirma ao terminar a fala |

- Frase (`core/fala.ts`): "<órgão>, <indicativo>, solicita nível <FL>, <motivo>". Na forma falada, os números saem
  algarismo por algarismo ("três nove zero", "meia" para o 6) e as letras do indicativo pelo alfabeto fonético da
  OACI (Anexo 10, Vol. II). Os indicativos são fictícios e não têm designador telefônico.
- **Modelo de projeto, a conferir com o MCA 100-16** (Fraseologia; conferir edição vigente), como manda o estudo
  (`docs/estudo_ihm_desempenho_pseudopiloto.md` §4.3). Nome de chamada dos órgãos (`CHAMADA`): ilustrativo, conferir na AIP.
- Só a posição dona da aeronave (ou excedente) confirma a fala; outra posição recebe recusa.
- Sem síntese de voz no navegador, "Ouvir" e "Voz automática" ficam desligados; o pseudopiloto lê a frase e usa "Falado".

## Razão de curva
Opção do instrutor no painel (**Curva**), gravada no log como evento de sistema:
- `desempenho` (padrão): 25° de inclinação, no máximo 3°/s — vem do desempenho da aeronave.
- `padrão ATM002`: 3°/s até 14.000 ft e 1,5°/s acima. Fonte: ICEA, Manual do Aluno ATM002, 28/05/2021
  (raio de curva 0,5% da TAS até 14.000 ft e 1% acima). Use só quando o exercício pedir.

## Medição (antes × depois)
Em `tests/ref/bench_pseudopiloto_depois.txt`.
