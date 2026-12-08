# Handoff e transferência de comunicações (passo 3 do estudo)

Implementa a seção 2 do `docs/estudo_ihm_desempenho_pseudopiloto.md`.

## Arquivos
| Arquivo | Papel |
|---|---|
| `core/handoff.ts` | máquina de estados pura: `RegistroHandoff` (controle, comunicação, oferta, aceito), `estadoPara`, `aplicar` |
| `core/cenario.ts` | previsão do próximo setor, automação dos setores vizinhos, `handoff()`, `estadoHandoff()`, evidência de limite cruzado sem handoff |
| `view2d/tela.ts` | caixas na etiqueta (entrada branca piscando; saída/transferido dourada); destaque pelo **controle**; atalhos A, H e T |
| `ui/painel.ts` | bloco de handoff da selecionada (controle, comunicação, próximo setor, botões) e filtro "Handoff/TOC" na linha do tempo |
| `tests/handoff.test.ts` | 9 testes |

## Estados (vistos por um setor)

```
não concernido → notificado (previsto como próximo) → HANDOFF RECEBIDO (pisca)
→ assumido → handoff oferecido → transferido (aceito; comunicação ainda aqui) → comunicação transferida
```

O estado "coordenado" (nível/ponto/hora acordados) entra com o XFL, no passo 4.

Transferência de controle e de comunicações são eventos distintos [O1][O2]: aceito o handoff, o controle
passa ao receptor, mas a aeronave só muda de frequência quando o transferidor faz a transferência de
comunicação (TOC).

## Ações

| Ação | Quem | Condição |
|---|---|---|
| oferecer (H) | quem tem o controle | sem oferta nem aceite pendente |
| aceitar (A) / recusar | o destino da oferta | oferta em aberto |
| retomar | quem ofereceu | oferta em aberto |
| transferir comunicação (T) | quem entregou o controle | depois do aceite |

Ação fora do estado é recusada sem mudar nada e **também** vai para a linha do tempo.

## Operador × setores automáticos
- Escolher a **Posição** no painel define o console do operador (`cfg.operador`). Esse setor só age à mão.
- Os demais setores, a área externa (`EXT`) e as torres (`TWR-xxxx`) agem sozinhos:
  - oferecem quando a previsão indica o próximo setor a até 120 s;
  - aceitam 8 s depois da oferta;
  - transferem a comunicação 5 s depois do aceite.
- Na chegada, o APP entrega à TWR a 6 NM da cabeceira.
- Sem posição escolhida, todos os setores são automáticos.

**Tempos: valores de projeto, a validar com as cartas de acordo operacional (LoA) e a ICA 100-37 (conferir
edição vigente).** Estão em `CONFIG_HANDOFF_PADRAO`.

## Previsão do próximo setor
- A cada varredura, a posição é prevista de 15 em 15 s até 180 s, pela rota (fixo a fixo, com altitude
  interpolada) ou, sob vetoração, em linha reta na proa.
- O próximo setor é o primeiro órgão diferente do atual (`setorDono`).
- Se a aeronave já está num setor que não tem o controle, esse setor é o próximo, com 0 s.

## Evidência (não é reprovação)
- Quando a aeronave entra num setor que não tem o controle, o log registra "entrou em X sem handoff
  aceito", com `dados.evidencia = 'limite_sem_handoff'`.
- Com todos os setores automáticos, isso fica abaixo de 10% dos aceites (teste). Com o operador parado,
  aparece: é a evidência para o instrutor.

## Medição (antes × depois)
INDICATIVO (container, Chromium headless, sem GPU). Antes: `tests/ref/bench_desempenho_depois.txt`.
Depois: `tests/ref/bench_handoff_depois.txt`.

| Medida | Antes | Depois |
|---|---|---|
| fps, 150 | 61 | 61 (mín. 60) |
| Passo do motor, 150 | mediana 3,6 ms, p95 4,1 ms | mediana 3,3 ms, p95 4,9 ms (pico no quadro com varredura + previsão) |
| Pior quadro, 300 | ≈ 18,4 ms | ≈ 20,5 ms — **acima de 16,7 ms**; fps mínimo 60 |

Com 300 aeronaves o motor já passa do orçamento de um quadro. Se 300 virar requisito: espalhar a previsão
por quadros (uma fração das aeronaves por varredura) e fatiar o passo do motor.

## Limitações
- Limites = contorno ilustrativo dos volumes; sem pontos de transferência da LoA nem coordenação de nível (XFL).
- Previsão com GS constante.
- A transferência de comunicação muda só o estado; a "chamada na nova frequência" vem com o lado piloto.
