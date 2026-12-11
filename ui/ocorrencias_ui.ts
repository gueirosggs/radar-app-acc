/**
 * Seção "Ocorrências (TA/RA)" do painel: lista as ocorrências do exercício (core/acas.ts) com a classificação
 * preliminar (ICA 81-4/2026) e a categoria OACI correspondente, e abre a revisualização radar
 * (revisualizacao.html) ou baixa o pacote em JSON. Evidência para a apuração, nunca veredito.
 */
import type { Simulacao } from '../core/cenario';
import { CATEGORIA_ICAO, PARAM_OCORRENCIA, type Ocorrencia } from '../core/acas';

const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
export const CHAVE_REVIS = 'radar_revisualizacao';
const f2 = (n: number) => (Number.isFinite(n) ? n.toFixed(2).replace('.', ',') : '—');
const mmss = (s: number) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.round(s % 60)).padStart(2, '0')}`;

export interface PacoteRevisualizacao { versao: 1; ocorrencia: Ocorrencia; inicioUtcMin: number | null; cenario: string; espaco: string; geradoEm: string }

export function pacote(sim: Simulacao, o: Ocorrencia): PacoteRevisualizacao {
  return { versao: 1, ocorrencia: o, inicioUtcMin: sim.cfg.roteiro?.inicioUtcMin ?? null, cenario: sim.cfg.roteiro?.id ?? `sintético seed ${sim.cfg.seed}`, espaco: sim.cfg.espaco, geradoEm: new Date().toISOString() };
}

export function montarSecaoOcorrencias(painel: HTMLElement, obterSim: () => Simulacao) {
  const s = document.createElement('section'); s.className = 'grp';
  s.innerHTML = `<h2>Ocorrências (TA/RA) <small>gravação radar preservada</small></h2>
    <div id="ocLista" class="fonte">Nenhuma ocorrência.</div>
    <div class="fonte">Abre com TA, RA (TCAS, de bordo) ou perda de separação; fecha ${PARAM_OCORRENCIA.fechaAposS} s depois do último aviso.
      Revisualização: ${PARAM_OCORRENCIA.antesS / 60} min antes até o fechamento. Classificação <b>preliminar</b> (ICA 81-4/2026, art. 4º; OACI Doc 4444 16.3.2) — a oficial é da apuração.</div>`;
  const sel = painel.querySelector('#sel'); painel.insertBefore(s, sel);
  const lista = s.querySelector<HTMLElement>('#ocLista')!;
  let assinatura = '';
  const linha = (o: Ocorrencia, aberta: boolean) => `<li class="oc ${o.classificacao.replace(/ /g, '-')}">
    <b>${esc(o.id)}</b> ${esc(o.par.join(' × '))} · ${o.aviso ?? 'perda'} · <b>${esc(o.classificacao)}</b> (OACI ${esc(CATEGORIA_ICAO[o.classificacao])})<br>
    menor ${f2(o.menor.hNm)} NM / ${Number.isFinite(o.menor.vFt) ? Math.round(o.menor.vFt) : '—'} ft · mínimo ${o.minimoNm} NM/${o.minimoFt} ft · perda ${o.perdaS} s ·
    T+${mmss(o.inicioS)}${o.fimS !== null ? `–${mmss(o.fimS)}` : ' (em andamento)'} · ${esc(o.orgaos.join(', ') || '—')}
    ${Object.keys(o.raSentidos).length ? `<br>RA: ${esc(Object.entries(o.raSentidos).map(([k, v]) => `${k} ${v.toLowerCase()}`).join(', '))}` : ''}
    ${aberta ? '' : `<br><span class="btns"><button type="button" data-rev="${esc(o.id)}">Revisualizar</button><button type="button" data-baixar="${esc(o.id)}">Baixar pacote</button></span>`}</li>`;
  function atualizar() {
    const sim = obterSim(), fech = sim.ocorrencias.lista, abertas = sim.ocorrencias.emAndamento;
    const ass = `${fech.length}|${abertas.map(o => `${o.id}${o.classificacao}${o.aviso}${o.perdaS}`).join(',')}`;
    if (ass === assinatura) return; assinatura = ass;
    lista.innerHTML = fech.length + abertas.length
      ? `<ul class="oc-lista">${abertas.map(o => linha(o, true)).join('')}${fech.slice().reverse().map(o => linha(o, false)).join('')}</ul>` : 'Nenhuma ocorrência.';
  }
  lista.addEventListener('click', e => {
    const b = (e.target as HTMLElement).closest('button'); if (!b) return;
    const sim = obterSim(), id = b.dataset.rev ?? b.dataset.baixar, o = sim.ocorrencias.lista.find(x => x.id === id); if (!o) return;
    const p = pacote(sim, o);
    if (b.dataset.rev) {
      try { localStorage.setItem(CHAVE_REVIS, JSON.stringify(p)); } catch { /* sem armazenamento: só o download funciona */ }
      window.open('revisualizacao.html', `revis-${o.id}`);
    } else {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([JSON.stringify(p)], { type: 'application/json' }));
      a.download = `revisualizacao_${o.id}.json`; a.click(); URL.revokeObjectURL(a.href);
    }
  });
  setInterval(atualizar, 1000);
  return { atualizar, zerar: () => { assinatura = ''; atualizar(); } };
}
