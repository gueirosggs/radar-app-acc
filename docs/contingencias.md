# Contingências e situações especiais — treino, medição e evidência

Atualizado em 10/12/2026. Código: `core/contingencia.ts`; testes: `tests/contingencia.test.ts`.
Toda regra cita a fonte, sempre com o aviso "conferir edição vigente".

## 1. O que fica onde (segurança da informação)
| Conteúdo | Onde | Por quê |
|---|---|---|
| Catálogo genérico: tipos de contingência, ações por papel, prazos de referência, métricas | repositório público | vem só de normas públicas (Doc 4444 cap. 8.8.3 e 15; ICA 100-37) |
| Procedimentos do órgão tirados do MOP: telefones, ramais, responsáveis, autonomias de equipamento, fases de transição, cadeia de acionamento | `privado/contingencias.json`, fora do Git e do artefato, servido só pelo servidor do órgão depois do login | o MOP é marcado como confidencial e o plano de degradação de um órgão ATC é informação sensível de infraestrutura crítica; vale a regra permanente "nenhum dado operacional restrito no repositório" |
| Evidências (fichas de treino) | servidor do órgão (VPS), por código | F4: nada de nome; acesso por papel (módulo, seção 0) |

Formato do arquivo privado (exemplo sem conteúdo real):
```json
[{ "id": "CT-RDT", "acoes": [
   { "id": "detectar", "papel": "ATCO", "texto": "<texto do MOP>", "prazoS": 15, "fonte": "MOP <órgão> <item>" },
   { "id": "fase_1", "papel": "COORD", "texto": "<fase do MOP>", "depoisDe": ["detectar"], "fonte": "MOP <órgão> <item>" } ] }]
```
`mesclarPrivado` acrescenta ou troca ações e nunca remove as genéricas.

## 2. Catálogo (`CONTINGENCIAS`)
| Id | Situação | Gatilho no simulador | Exercícios |
|---|---|---|---|
| CT-EMG | Emergência (7700, MAYDAY, PAN PAN) | código SSR 7700 | RC-01 |
| CT-COM | Falha de comunicações da aeronave | código SSR 7600 | RC-09 |
| CT-ILI | Interferência ilícita | código SSR 7500 | RC-01 |
| CT-DES | Descida de emergência | descida a partir do nível | RC-10 |
| CT-CMB | Combustível mínimo ou emergência de combustível | pedido do piloto | RC-01 |
| CT-RDP | Degradação parcial da vigilância | some parte da síntese radar | RC-02 |
| CT-RDT | Perda total da visualização, com transição para controle convencional | tela sem alvos | RC-02 |
| CT-FRQ | Falha de frequência do setor | frequência muda | RC-09 |
| CT-ENE | Falha de energia | aviso de sistema | RC-02 |
| CT-GNS | Perda de GNSS | reporte do piloto | RC-08 |

Cada ação traz: o papel (ATCO, ASS, COORD, SUP ou CHEFE), um prazo de referência em segundos (escolha de projeto para
medir, não valor normativo), a ordem esperada (`depoisDe`) e a fonte.

## 3. Como treinar
1. Progressão (catálogo RC): primeiro uma contingência com pouco tráfego, depois com tráfego de pico; por último, duas
   ao mesmo tempo (ex.: 7600 durante a degradação parcial).
2. Treino em equipe (IN-02): a mesma contingência com ATCO, coordenador e supervisor, cada um no seu papel. Mede a
   cadeia de acionamento, não só a pessoa.
3. Antes do exercício: briefing com o item do MOP. Depois: debriefing com a linha do tempo das ações.
4. Situações raras (7500, perda total, energia): repetir em intervalo programado no treino de reciclagem. O Reg. (UE)
   2015/340 prevê treino de situações anormais e de emergência na reciclagem (referência de método; conferir edição
   vigente).

## 4. Como medir (`RegistroContingencia`)
- **Primeira resposta**: segundos do gatilho até a primeira ação marcada (detecção).
- **Por ação**: se foi feita, em quanto tempo, se ficou dentro do prazo de referência, se saiu fora da ordem esperada.
- **Omissões**: ações esperadas que não foram feitas.
- **Segurança**: perdas de separação durante a contingência e a menor separação, comparadas ao mínimo em vigor
  (5 NM ou 3 NM, ICA 100-37).
- **Observações do instrutor**: texto livre, sem nomes.

## 5. Como registrar e gerar evidência
- `fechar()` gera a **Evidência** com: órgão, exercício, códigos do aluno e do instrutor, horário, versão do app,
  normas usadas e o aviso "não é critério automático de reprovação".
- `evidenciaCsv()` gera uma linha por contingência treinada para o histórico, que alimenta o painel com linha do tempo.
- `resumoIntegridade()` calcula o SHA-256 do registro. O resumo guardado junto prova, na inspeção, que o registro não
  foi alterado depois.
- Para a autoridade e as inspeções, o pacote de evidência por período traz: a matriz contingência × ATCO (código) ×
  data do último treino; as métricas de cada treino; a versão do MOP e das normas usadas; e os resumos SHA-256.
  Isso atende ao registro de treino da ICA 100-18 e alimenta o SGSO (ICA 63-47). Conferir edição vigente.

## 6. Ainda falta (próximas etapas)
- No simulador: injetar os gatilhos (códigos SSR, apagar parte da síntese radar ou a tela toda, falha de frequência).
- Tela do instrutor para marcar as ações; parte delas será marcada sozinha pelo simulador (ex.: a detecção quando o
  ATCO seleciona a aeronave em 7700).
- Exportação do pacote de evidência em PDF e CSV, com os resumos SHA-256.
- Carregar `privado/contingencias.json` do servidor depois do login.
