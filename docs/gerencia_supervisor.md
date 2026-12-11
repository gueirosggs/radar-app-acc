# Gerência do sistema e posição supervisor (nome a definir)

Definição do idealizador, 10/12/2026: a visão geral do radar ("Todos — visão geral", com o quadro do órgão)
vai virar o **gerenciador do sistema de tráfego aéreo** e a **posição supervisor**. O sistema de torre se
chama Sequentia; este ainda não tem nome. Este documento registra o escopo e propõe fases. Só está
implementado o que a tabela marca como existente.

## 1. O que a posição verá e fará
1. Visualização radar e ADS-B.
2. Escalas.
3. Abrir e fechar setores.
4. Informações de AMAN e DMAN.
5. Funcionamento de todos os equipamentos: rede, painéis, monitores e sensores (radar e estações ADS-B).
6. Plano de voo e LRO.
7. Outras informações de gerência.

Ajuste de classificação: plano de voo e LRO não são sensores. O plano de voo vem do processamento de dados de
voo (FDP, mensagens AFTN/AMHS); o LRO é um registro do órgão. Para o modelo de dados, separar:

| Grupo | Itens |
|---|---|
| Sensores | radar, estações ADS-B |
| Sistemas | processamento de planos de voo, rede, servidores |
| Posições | consoles, monitores, painéis |
| Registros | LRO |

## 2. O que já existe no repositório
| Item | Situação | Onde |
|---|---|---|
| Radar 2D, visão geral dos 4 órgãos, quadro de setores (frequência, aeronaves) | existe | `index.html`, `view2d/tela.ts` |
| ADS-B | não modelado; o simulador tem só radar, com período de varredura | — |
| Escalas | integração especificada | `docs/integracao_escalas.md` |
| Abrir/fechar setores | o agrupamento de setores por console existe | `docs/consoles_agrupados.md` |
| AMAN | só o sequenciador do Point Merge de SBGR | `core/pms.ts` |
| DMAN | não existe; é assunto da torre (Sequentia) | — |
| Equipamentos | degradações técnicas no treino de contingências | `core/contingencia.ts`, `docs/contingencias.md` |
| Plano de voo | modelo do simulador | `docs/plano_de_voo.md` |
| LRO | LRO eletrônico só com códigos (F1) e a ação "Registrar no LRO" do supervisor nas contingências (ainda separadas; a ligação entra na F2) | `core/supervisor.ts`, `core/contingencia.ts` |

## 3. Fases propostas (para decisão do idealizador)
| Fase | Conteúdo | Por quê | Fonte |
|---|---|---|---|
| F1 | Painel do supervisor: abrir e fechar setores (agrupar e desagrupar consoles, com hora registrada), carga por setor (aeronaves agora e previstas) e LRO eletrônico só com códigos (F4) | usa o que já existe (agrupamento e papel SUP das contingências); configurar setores pela carga é a decisão central do supervisor | MCA 100-26 (2025), capacidade ATC: NRef, NPico, 19 min; ICA 100-22 (2023), 5.2.1.5 a 5.2.1.8: configuração de setores; ICA 63-33 (2023), 1.3.43, e ICA 81-4 (2026): LRO; ICAO Doc 9426, *ATS Planning Manual* (setorização e carga de trabalho) — conferir edição vigente. **Situação: protótipo para validação, `docs/supervisor_f1.md`**. F1b (Coordenador e Assistente; o Chefe de Equipe fica): região de coordenação (3 a 5 posições por coordenador, MOP do APP-SP 4.4.3), aviso de NRef e proposta de abrir setor ao supervisor, tráfego relacionado do assistente, AGR/DGR no LRO (MOP do APP-SP 4.4.4); seção 8 do mesmo documento. F1c (11/12/2026): Chefe de Equipe administrativo (acompanha e confere o LRO, CNF; sem instrução), avisos e propostas no LRO com a função de quem agiu, coordenação pelo MOP de cada órgão (APP-SP 4.4.3, APP-RJ 6.4.7; genérica sem MOP), regiões do MOP só em arquivo privado, AGR/DGR pela decisão do supervisor; seção 9 do mesmo documento |
| F2 | Estado dos equipamentos: operacional, degradado ou inoperante por sensor, sistema e posição, ligado às degradações das contingências | um modelo de estados único evita duas verdades entre o painel e o treino | decisão de projeto |
| F3 | AMAN (sequência de chegada por aeródromo, a partir do PMS e da demanda) e DMAN (recebido do Sequentia) | o supervisor do APP vê a sequência; o DMAN nasce na torre | EUROCONTROL, *Arrival Manager — Implementation Guidelines and Lessons Learned* (2010); EUROCONTROL, *Airport CDM Implementation Manual* (sequenciamento pré-partida) — conferir edição vigente |
| F4 | ADS-B como segundo sensor (estações, cobertura, falha por estação) e escalas reais | depende do modelo de estados (F2) e da integração de escalas | ICAO Doc 9924, *Aeronautical Surveillance Manual* — conferir edição vigente |
