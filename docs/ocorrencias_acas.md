# Ocorrências ACAS (TA/RA), revisualização radar e fonia

Fase 1. Tudo aqui é **evidência para a apuração**, nunca veredito nem reprovação automática.
Números normativos com fonte; conferir a edição vigente de cada documento.

## 1. O que o sistema faz

- **ACAS (TCAS II simplificado)** em cada passo de 1 s, para aeronaves equipadas (esteira ≠ L).
  - Limiares (τ, DMOD, ZTHR) por nível de sensibilidade: FAA, *Introduction to TCAS II v7.1* (2011), tabela 3.
  - Simplificações de projeto: filtro de passagem (HMD) com limiar = DMOD do RA; sem reversão; sem RA de ajuste de razão; sem inibição de "descer" perto do solo; coordenação pelo indicativo (no lugar do endereço modo S).
- **Ocorrência** abre com TA, RA ou perda de separação (STCA).
  - Fecha 60 s depois do último evento.
  - Guarda a gravação radar desde 120 s antes, a classificação preliminar e a transcrição da fonia.
- **Classificação preliminar** (ICA 81-4/2026, art. 4º):

  | Situação | Critério | Categoria OACI aproximada (Doc 4444 16.3.2) |
  |---|---|---|
  | risco crítico | ≤ 0,5 NM e ≤ 500 ft | A — risk of collision |
  | risco potencial | abaixo do mínimo (TMA 3 NM / rota 5 NM e 1.000 ft) sem chegar ao crítico | B — safety not assured |
  | sem perda de separação | — | C — no risk of collision |

  A OACI **não fixa distâncias**: classifica pelo risco real, residual, depois da ação evasiva. Os números são do DECEA.
- **Revisualização** (`revisualizacao.html`): reproduz as varreduras gravadas (1–8×, linha do tempo), com rótulos, rastro, distância do par e a fonia até o instante.
  - O pacote vai pelo navegador (localStorage) ou por arquivo JSON ("Baixar pacote").
- **Sensor**: radar secundário (SSR modo C/S) simulado, varredura 4,5 s. Cada plote leva a fonte 'R'. ADS-B ('A') fica para a fase F4.
- **Fonia**: é a **transcrição** dos eventos do log (instruções, cotejamentos, relatos do piloto, coordenações).
  - Não há gravação de áudio. Gravar voz exigiria consentimento e tratamento de dado pessoal (LGPD).
  - Não há DCL/CPDLC no simulador. DCL é serviço de torre.

## 2. Resposta do piloto ao RA (roteiros com `respostaRa`)

| Momento | O que acontece | Fonte |
|---|---|---|
| RA + 5 s | piloto segue o RA a 1.500 ft/min (prevalece sobre a autorização) | PANS-OPS Doc 8168 Vol. I, Parte III, Seç. 3, Cap. 3 |
| RA + 12 s | "(indicativo), TCAS RA" | MCA 100-16 art. 69; Doc 4444 15.7.3.2; 12 s: projeto |
| instrução durante o RA | "impossibilitado, aviso de resolução" — instrução recusada e contada | MCA 100-16 art. 71 |
| fim do RA | "livre de conflito, retornando FLxxx" | MCA 100-16 art. 72 |
| nível retomado | "livre de conflito, FLxxx reassumido" | MCA 100-16 art. 72 |

- O TCAS é de bordo: o controlador só sabe do RA pelo relato do piloto.
- O log também traz uma linha de sistema "TCAS RA (subir/descer)" no instante do RA. Ela serve ao instrutor; no Brasil o RA não chega à tela do controlador (sem *RA downlink*).
- Fora do FO-17, o RA é registrado sem manobra, para não mudar os exercícios antigos (o FO-01-1 continua dando risco crítico).

## 3. Exercícios FO-17

| Passo | Roteiro | Console | Situação | Resultado sem ação do aluno (seed 1) |
|---|---|---|---|---|
| 1 | FO-17-1 | observação | cruzamento a 3 NM, FL350 | TA sem RA; menor 1,17 NM / 0 ft; risco potencial |
| 2 | FO-17-2 | ACC-CW | B738 deixa o FL340 sem autorização para o FL350 | RA coordenado; menor 0,12 NM / 1.600 ft; risco potencial |
| 3 | FO-17-3 | APP-SP | frontal a 7.000 ft na TMA | RA; menor 0,00 NM / 1.050 ft; risco potencial (sem a resposta ao RA: risco crítico) |
| 4 | FO-17-4 | observação | as duas situações em sequência | 2 ocorrências; o aluno faz a apuração na revisualização |

Evidências na ficha (`assessment/metricas_roteiro.ts`):

- ocorrências e classificação preliminar;
- relatos de RA;
- instruções durante o RA;
- tempo médio entre "livre de conflito" e a reautorização.

O que não é medido automaticamente (cabe ao instrutor):

- se o controlador acusou o relato;
- se deu informação de tráfego;
- a apuração do aluno no passo 4.

## 4. Fontes

- FAA, *Introduction to TCAS II Version 7.1*, 2011, tabela 3.
- OACI, PANS-ATM (Doc 4444), 15.7.3 e 16.3.2. Lido via:
  - https://skybrary.aero/articles/airprox
  - https://www.bazl.admin.ch/en/aircraft-proximities
- UKAB (categoria E, só no Reino Unido):
  - https://www.airproxboard.org.uk/Learn-more/Contributory-factors-and-risk-ratings/
  - https://www.airproxboard.org.uk/media/44un34fv/ukab-guidelines-on-factors-and-risk-jun-2019.pdf
- OACI, PANS-OPS (Doc 8168), Vol. I.
- DECEA, ICA 81-4/2026 (art. 4º) e MCA 100-16/2025 (art. 69–72).
