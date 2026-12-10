/**
 * Página de gestão (gestao.html) no Padrão Digital de Governo (gov.br DS 3.7, core-lite):
 * pessoal com fadiga por órgão (core/efetivo.ts) e catálogo de contingências (core/contingencia.ts).
 * Só leitura; os números vêm do mesmo núcleo do simulador, sem cópia.
 */
import '@govbr-ds/core/dist/core-lite.min.css';
import './portal.css';
import { pessoalOrgao, PARAM_EFETIVO } from '../core/efetivo';
import { CONTINGENCIAS } from '../core/contingencia';

const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
const hh = (h: number) => { const m = Math.round((h % 24) * 60); return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
const SETORES = PARAM_EFETIVO.setores_orgao as Record<string, number>;
const CATEG: Record<string, string> = { emergencia_voo: 'Emergência em voo', degradacao_tecnica: 'Degradação técnica', seguranca: 'Segurança (AVSEC)' };

const sel = document.getElementById('orgao') as HTMLSelectElement;
sel.innerHTML = Object.keys(SETORES).filter(k => !k.startsWith('_')).map(o => `<option>${o}</option>`).join('');
sel.value = new URLSearchParams(location.search).get('orgao') ?? 'APP-SP';

function pessoal() {
  const o = sel.value, p = pessoalOrgao(o, SETORES[o]);
  const falhas = p.verificacoes.filter(v => !v.ok).length;
  document.getElementById('pessoal-conteudo')!.innerHTML = `
  <div class="br-message ${falhas ? 'warning' : 'success'}" role="status"><div class="content"><span class="message-body">
    Classe ${p.classe} (ICA 63-33 Tab. 1). Efetivo operacional pela ICA: <strong>${p.eo}</strong>; com rendição no turno: <strong>${p.eoRendicao}</strong>.
    ${falhas ? `${falhas} verificação(ões) fora do limite — evidência para a chefia, não reprovação automática.` : 'Todas as verificações dentro dos limites.'}</span></div></div>
  <div class="br-table mb-4" data-search="false"><table><caption>Composição por turno — ciclo ${esc(p.ciclo.join(' '))}</caption>
    <thead><tr><th scope="col">Turno</th><th scope="col">Controle + assistente</th><th scope="col">Coordenador</th><th scope="col">Supervisor</th><th scope="col">Chefe</th><th scope="col">Posições</th><th scope="col">Na sala (com rendição)</th></tr></thead>
    <tbody>${p.turnos.map(t => `<tr><td>${t.id} ${hh(t.ini)}–${hh(t.fim)}${t.pcrcc ? ' (PCRCC)' : ''}</td><td>${t.comp.controle} + ${t.comp.assistentes}${t.ajusteMop ? ` <span class="br-tag bg-warning text-gray-80 small">+${t.ajusteMop} pelo mínimo do MOP</span>` : ""}</td><td>${t.comp.coordenadores}</td><td>${t.comp.supervisores}</td><td>${t.comp.chefe}</td><td>${t.comp.npo}</td><td>${t.sala}</td></tr>`).join('')}</tbody></table></div>
  <div class="br-table"><table><caption>Verificações (fadiga e mínimos do MOP)</caption>
    <thead><tr><th scope="col">Situação</th><th scope="col">Regra</th><th scope="col">Valor</th><th scope="col">Limite</th><th scope="col">Fonte</th></tr></thead>
    <tbody>${p.verificacoes.map(v => `<tr><td><span class="br-tag small ${v.ok ? 'bg-success' : 'bg-danger'}">${v.ok ? 'dentro' : 'fora'}</span></td><td>${esc(v.regra)}</td><td>${esc(v.valor)}</td><td>${esc(v.limite)}</td><td class="text-down-01">${esc(v.fonte)}</td></tr>`).join('')}</tbody></table></div>`;
}

function contingencias() {
  document.getElementById('cont-conteudo')!.innerHTML = `<div class="row">${CONTINGENCIAS.map(c => `<div class="col-lg-6 mb-4"><section class="br-card h-100" aria-labelledby="c-${c.id}">
    <div class="card-header"><h3 class="text-up-01 text-weight-semi-bold my-0" id="c-${c.id}">${esc(c.nome)}</h3>
      <p class="text-down-01 my-1">${c.id} · ${CATEG[c.categoria]} · exercícios ${c.exercicios.join(', ')}</p></div>
    <div class="card-content"><ol class="itens">${c.acoes.map(a => `<li><span><strong>${a.papel}</strong> — ${esc(a.texto)}${a.depoisDe ? ` <span class="text-down-01">(depois de: ${a.depoisDe.join(', ')})</span>` : ''}</span><span class="br-tag small bg-gray-20 text-gray-80">${a.prazoS ? `até ${a.prazoS} s` : 'sem prazo'}</span></li>`).join('')}</ol></div></section></div>`).join('')}</div>`;
}

sel.addEventListener('change', pessoal); pessoal(); contingencias();
