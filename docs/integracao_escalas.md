# Integração com o sistema de escalas (planejado — não implementado)

Situação: requisito registrado em 09/12/2026 pelo idealizador. Nada desta página está no código ainda.

## Requisito
- A escala fica sob responsabilidade do **Supervisor / Chefe de Equipe** de cada órgão (APP-SP, APP-RJ, ACC-BS, ACC-CW).
- O efetivo é **ativado em função do número de posições operacionais abertas**, não do número de setores.

## Feito em 09/12/2026
- O quadro do Chefe de Equipe conta **posições abertas pelo movimento** do órgão (`core/efetivo.ts`), com controlador e assistente por posição e as posições de apoio da ICA 63-33. Mesma formulação (MCA 100-26) do modelo de escala de APP do idealizador.

## Consequência no simulador (texto original)
- Hoje `EFETIVO` (`ui/painel.ts`) conta 1 ATCO por **setor** e 1 Supervisor a cada 4 setores (estimativa de projeto).
- Com setores agrupados num console (`docs/consoles_agrupados.md`), uma posição atende vários setores. O certo é contar **posições abertas da configuração ativa** = número de consoles. Ex.: 19 setores do ACC-BS agrupados em 8 consoles → 8 ATCO, não 19.
- Próximo passo de código: trocar a base de `EFETIVO` de setores para posições da configuração (agrupamento) escolhida pelo Supervisor/Chefe.

## Desenho proposto
| Item | Proposta | Justificativa |
|---|---|---|
| Sentido da integração | Somente leitura: o simulador **lê** a escala; não escreve nela | Evita dois sistemas mandando no mesmo dado |
| Formato inicial | Arquivo exportado (CSV/JSON) com esquema fixo; API depois | Funciona sem acesso de rede à rede operacional |
| Dados | Código do operador, função, órgão, turno, posição/console | Regra F4 e LGPD (Lei 13.709/2018, art. 6º, III — necessidade): **sem nome, sem dado pessoal** |
| Quem altera | Só Supervisor e Chefe de Equipe do próprio órgão | Requisito; depende do login (pendente: TOTP + reset pelo administrador) |
| Limites de jornada e fadiga | Ficam no sistema de escalas; o simulador só exibe | Não duplicar regra normativa |
| Dados de teste | Escalas fictícias | Regra "nenhum dado operacional restrito no repositório" |

## Fontes a conferir
- OACI, Anexo 11, gestão da fadiga nos serviços de tráfego aéreo (conferir edição vigente e o item).
- OACI, Doc 9966 — Manual for the Oversight of Fatigue Management Approaches (conferir edição vigente).
- Norma DECEA de escala/fadiga de ATCO: **não localizada em fonte pública**. Fornecer a ICA/MCA vigente.
- Referência acadêmica: Gomes, R. P. (2023), dissertação UnB — ferramenta de gerenciamento do risco da fadiga para ATCO (CINDACTA I): https://repositorio.unb.br/bitstream/10482/48526/1/2023_RodrigoPereiraGomes_DISSERT.pdf

## Perguntas em aberto
1. Qual sistema de escalas (nome, formato de exportação, quem administra)?
2. Quantas posições por órgão em cada configuração (MODOP)?
3. Proporção real Supervisor × posições e Chefe × órgão.
