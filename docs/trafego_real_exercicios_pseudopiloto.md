# Tráfego a partir da HOTRAN, exercícios básicos e comandos do pseudopiloto

Proposta de 08/12/2026, em resposta ao idealizador. Nada aqui está implementado ainda, exceto o que for
indicado como "já existe". Valores marcados "de projeto" precisam de validação.

## 1. Como usar a HOTRAN para gerar os voos

### 1.1 Fonte
- A HOTRAN (Horário de Transporte) é o registro dos voos regulares autorizados pela ANAC. Hoje o registro
  e a consulta ficam no **SIROS** (Sistema de Registro de Operações): consulta pública em
  https://siros.anac.gov.br/ (há webservice/API) e base dos serviços "vigentes e a vigorar", em **UTC**,
  na página "Bases de Registros de Serviços Aéreos" da ANAC
  (https://www.gov.br/anac/pt-br/assuntos/regulados/empresas-aereas/bases-de-registros-de-servicos-aereos).
- O voo efetivamente realizado (com horário real e cancelamentos) está nos dados abertos da ANAC
  ("Voos e operações aéreas" / VRA): https://www.anac.gov.br/acesso-a-informacao/dados-abertos/areas-de-atuacao/todos-os-dados-abertos.
- **Conferir no Manual do SIROS** (gov.br/anac, "Manual SIROS") os nomes exatos dos campos. Espera-se:
  empresa (ICAO), número do voo, equipamento, origem e destino (ICAO), horários de partida e chegada,
  dias da semana e vigência. Não li o layout do arquivo nesta sessão.
- São dados **públicos**. Mesmo assim, o idealizador decide se a Fase 2 usa indicativos reais
  (ver 1.4).

### 1.2 Do horário ao tráfego da tela

| Etapa | O que faz | Observação |
|---|---|---|
| 1. Importar | `tools/importar_siros.py` lê o CSV/JSON do SIROS (ou do VRA), converte para `.md`/JSON em `fontes/` conforme a regra de documentos | original fora do Git, com a origem anotada |
| 2. Filtrar | voos com origem **ou** destino num aeródromo das TMA SP e RJ (SBSP, SBGR, SBKP, SBRJ, SBGL e os demais da área) | dá partidas e chegadas |
| 3. Classificar | partida, chegada, ponte (SP↔RJ) e cruzamento (origem e destino fora, mas a rota ortodrômica corta a área) | o sobrevoo do ACC sai do cruzamento; precisa da base nacional inteira |
| 4. Janela | escolher dia e faixa horária (ex.: pico das 10–11 UTC de uma segunda) | a contagem real por hora dá a carga do exercício |
| 5. Hora no setor | com a rota e o desempenho (OpenAP), calcular quando cada voo cruza a borda da área | partida: hora da decolagem; chegada: hora de pouso menos o tempo de voo dentro da área |
| 6. Entrada e saída | ponto de entrada pela direção da origem ou do destino (rumo ortodrômico) | na F1, pontos ilustrativos; depois, fixos de transferência |
| 7. Tipo e esteira | equipamento → tipo ICAO → perfil OpenAP e categoria de esteira | tipos sem perfil OpenAP usam o perfil genérico, marcado "estimado" |
| 8. Cenário | gravar o JSON do exercício (lista de voos com hora de aparecimento, rota e nível) | o motor já recebe tráfego; falta a entrada por lista |

### 1.3 O que falta no motor para isso
- **Partidas (SID):** SID ilustrativa feita em 08/12/2026 (`docs/plano_de_voo.md` §1.1); SID reais na Fase 2.
- **Rotas por fixos nomeados:** para partidas e chegadas reais seria preciso STAR, SID e aerovias da AIP.
  A AIP é pública, mas a regra da Fase 1 é polígono e rota ilustrativos. Fica para a fase com dados reais.
- **Cenário por lista** (`cenario.json`) no lugar do gerador aleatório.

### 1.4 Decisões (idealizador, 08/12/2026; item 1 substituído em 11/12/2026)
> **11/12/2026 — substitui o item 1:** grade SIROS com **indicativos reais**, carregada por dia e hora local/UTC
> como no simulador de torre ("o objetivo é tornar o simulador 100% próximo do real"). Implementado em
> `core/grade.ts` (ver `docs/grade_siros.md`). O gerador sintético (indicativos fictícios) continua disponível.

1. ~~**Indicativos fictícios.**~~ A HOTRAN/SIROS entra só como **densidade e mistura** (voos por hora, origem e
   destino, tipos). Nenhum indicativo real no cenário.
2. **Pico de referência:** segunda-feira, 10–12 UTC.
3. **STAR/SID reais da AIP a partir da Fase 2.** Na Fase 1, rotas e fixos ilustrativos (nomes sintéticos,
   ver `docs/plano_de_voo.md`).

## 2. Exercícios básicos (radar APP e ACC)

Os exercícios básicos são os FO do catálogo (`docs/catalogo_exercicios.md`). Aplicados ao radar, com
progressão por **tráfego** (quantidade e mistura) e por **complexidade** (conflitos injetados, fluxos
cruzados, falhas). A duração de cerca de 45 min e o ciclo briefing → execução → debriefing vêm do basic
training de Zagreb/HUSK (fonte secundária, no catálogo), não de norma do DECEA.

| Exercício | Console | Tráfego | O que o motor registra como evidência | Depende de |
|---|---|---|---|---|
| FO-01 Monitoramento e detecção de conflito | qualquer | 10–20 voos, sem instrução | tempo até o operador marcar o conflito antes do STCA | marcação de conflito: comando `CF` (feito 08/12/2026) |
| FO-02 Separação por vetoração | APP-SP | chegadas convergentes | perdas de separação, número de instruções, desvio de rota | já existe (proa, STCA) |
| FO-03 Separação vertical | ACC-CW | cruzamentos em níveis | perdas, níveis fora do semicircular | já existe |
| FO-04 Velocidade e sequenciamento | APP-SP ou APP-RJ | chegadas em fila (HOTRAN do pico) | espaçamento na final × esteira, atraso | já existe (esteira, IAS) |
| FO-05 Espera | APP | excesso de chegadas | espera usada, níveis | espera (passo 4) |
| FO-06 Coordenação e transferência | dois consoles | fluxo APP ↔ ACC | oferta antes do limite, aceite, transferência de comunicação, limite cruzado sem handoff | **handoff já existe** |
| FO-07 Convencional | ACC | poucos voos, sem radar | separação por tempo e nível | modo sem radar (falta) |
| FO-09 Fraseologia e cotejamento | qualquer | qualquer | cotejamento ausente ou errado | lado piloto (seção 4) |

FO-08 é de aeródromo (TWR) e roda no simulador de torre.

**Progressão proposta (de projeto):** nível 1 com 8–10 voos e só um fluxo; nível 2 com 15–20 e dois
fluxos; nível 3 com o pico da HOTRAN do setor e um conflito injetado; nível 4 com o pico mais uma
degradação (falha de radar ou de comunicação). Nenhum resultado do simulador reprova sozinho: o motor
produz evidência para o instrutor (regra permanente do módulo).

## 3. A área do print

É a própria tela 2D do simulador, com o tema "Sala iluminada". **Tudo nela é ilustrativo**: não é a
carta real.

| Elemento | O que é |
|---|---|
| Círculo tracejado à esquerda "TMA-SP 000–195" | volume ilustrativo da TMA-SP, do solo ao FL195, dono APP-SP |
| Círculo tracejado à direita "TMA-RJ 000–195" | idem TMA-RJ, dono APP-RJ |
| Retângulo tracejado "Corredor SP-RJ 060–195" | corredor da ponte aérea, FL060–FL195, do ACC-CW, delegável a um APP conforme a fase (`data/delegacao.json`; vigente: APP-RJ) |
| Linha horizontal tracejada | limite ilustrativo ACC-BS (norte) / ACC-CW (sul), em 22°30'S |
| Linha azul contínua | costa generalizada (28 pontos), Guaratuba–Vitória |
| Anéis | 10 NM centrados em SBSP (o centro e o espaçamento se escolhem no painel) |
| Alvo com traço | posição na última varredura; o traço é a projeção de 1 min na proa |
| Etiqueta "CRX132 / 131 36" | indicativo; nível em centenas de pés (FL131) e velocidade no solo em dezenas de nós (360 kt) |

### Etiqueta amarela e vermelha
- **Amarela (cautela):** o STCA prevê perda de separação nos próximos 120 s, ou o espaçamento de esteira na
  final está abaixo do exigido. É aviso: ainda não houve perda.
- **Vermelha com "CA", piscando (alerta):** perda de separação **agora** (abaixo de 3 NM e 1.000 ft na TMA,
  5 NM e 1.000 ft em rota).
- Mínimos pela ICA 100-37 (conferir edição vigente). O horizonte de 120 s é valor de projeto, a validar.
- No print há muitas amarelas na TMA-SP porque as rotas automáticas não se separam entre si e o tráfego é
  denso. É a carga de trabalho do exercício.
- Quando o operador escolhe uma posição, aparecem também as caixas de handoff: branca piscando (oferta
  recebida, aceitar) e dourada (oferecido ou transferido).

## 4. Comandos do simulador (lado piloto)

### 4.1 Situação hoje
O controlador clica na aeronave e manda proa, nível e velocidade direto pelo painel. Serve para testar o
motor, mas **não é o lado piloto**: na operação, o controlador fala e o piloto executa e coteja.

### 4.2 Modo A — pseudopiloto humano (feito 08/12/2026, ver `docs/pseudopiloto.md`)
- Estação própria (`#pseudopiloto`, outra aba ou outra máquina), sincronizada com a do controlador. Seis
  aeronaves por pseudopiloto, conforme a decisão do idealizador.
- O controlador **só fala** (sala ou rádio). O pseudopiloto ouve, coteja em voz e digita o comando.
- O comando entra no mesmo log, com o pseudopiloto como autor e a hora. Assim dá para medir o tempo entre
  a fala e a execução.

**Gramática proposta** (curta, para digitar rápido; os nomes finais saem do MCA 100-16):

| Comando | Exemplo | Efeito |
|---|---|---|
| proa (com lado opcional) | `SIM110 P270` · `SIM110 P270D` | proa 270, pelo lado indicado |
| nível | `SIM110 N150` | sobe ou desce para o FL150, com a razão do perfil |
| velocidade IAS / Mach | `SIM110 V250` · `SIM110 M78` | IAS 250 kt / Mach 0,78 |
| direto | `SIM110 D GSP3` | direto ao fixo (nomes sintéticos da Fase 1) |
| espera | `SIM110 E ISP17R` | espera à direita no fixo |
| altitude | `SIM110 A050` | altitude 5.000 ft |
| XFL (strip) | `SIM110 X160` | nível de saída coordenado (registro do controlador) |
| retomar rota | `SIM110 R` | retoma a navegação |
| código SSR | `SIM110 S4512` | transponder |
| frequência | `SIM110 F 119.05` | aceita a transferência de comunicação; sai da lista do controlador |
| aproximação | `SIM110 ILS 17R` | intercepta e faz a aproximação |

Atalhos: aeronave selecionada na lista, só o comando (`P270`). Teclas de função para os mais usados.

### 4.3 Modos B e C (IA)
- **B, por texto:** o controlador digita a autorização em fraseologia; o sistema extrai comando e valor,
  executa e coteja por escrito.
- **C, por voz:** fala → texto → comando → cotejamento em voz sintetizada.
- Os dois dependem do MCA 100-16 e da ICA 100-37 vigentes. Ainda faltam: o código ou os PDFs do Portal
  DO-ATM.
- Pela decisão do idealizador, no modo IA não há o limite de 6 aeronaves por piloto.

## 5. Ordem sugerida
1. Strip eletrônica e comandos de plano de voo (CFL/XFL, direto, espera, SSR) — passo 4 do estudo. **Feito 08/12/2026** (`core/comandos.ts`; a estação do pseudopiloto reusa o mesmo interpretador).
2. Estação do pseudopiloto, modo A, com a gramática da seção 4.2. **Feito 08/12/2026** (`docs/pseudopiloto.md`; mesma máquina — outra máquina exige WebSocket).
3. Importador SIROS/VRA e cenário por lista (decisões da seção 1.4 já tomadas). **Importador feito 08/12/2026** (`docs/demanda.md`); cenário por lista de voos fica com as partidas.
4. Partidas (SID ilustrativa) e os FO-01 a FO-06 como cenários prontos. **Partidas e cenários FO-01 a FO-06 (passo 1) feitos 08/12/2026** (`docs/cenarios_prontos.md`).
