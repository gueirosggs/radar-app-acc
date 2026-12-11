/**
 * Painel técnico em janela separada (pedido do idealizador, 11/12/2026): a janela principal fica só com o radar
 * em tela cheia, e o painel (tempo, tráfego, roteiros, grade, ocorrências, ficha, métricas) vai para outra janela,
 * que pode ficar no segundo monitor. Prática das salas de controle: tela de situação para quem controla, dados
 * técnicos para o instrutor/supervisor em outro monitor.
 *
 * Como funciona: o MESMO elemento #painel é movido para a janela nova (mesma origem), com os ouvintes e a
 * simulação da janela principal — nada é copiado nem sincronizado, e não há segunda simulação. Buscas por id no
 * `document` principal (ex.: `#cenario`) caem na janela do painel quando o elemento não está mais aqui.
 * Fechando a janela (ou "Voltar o painel"), o painel volta para o lado do radar.
 * Limite: o som do alarme depende de um clique na janela do RADAR (o navegador libera o áudio por janela).
 */
type Busca = { querySelector: typeof document.querySelector; querySelectorAll: typeof document.querySelectorAll; getElementById: typeof document.getElementById };

export function montarDestaquePainel(botao: HTMLButtonElement, painel: HTMLElement, app: HTMLElement) {
  let w: Window | null = null, vigia = 0, espelhoTema: MutationObserver | null = null;
  const d = document as unknown as Partial<Busca>;

  const instalarBusca = (outro: Document) => {
    const q = Document.prototype.querySelector, qa = Document.prototype.querySelectorAll, gi = Document.prototype.getElementById;
    d.querySelector = ((s: string) => q.call(document, s) ?? q.call(outro, s)) as Busca['querySelector'];
    d.querySelectorAll = ((s: string) => { const a = qa.call(document, s); return a.length ? a : qa.call(outro, s); }) as Busca['querySelectorAll'];
    d.getElementById = ((s: string) => gi.call(document, s) ?? gi.call(outro, s)) as Busca['getElementById'];
  };
  const tirarBusca = () => { delete d.querySelector; delete d.querySelectorAll; delete d.getElementById; };

  const voltar = () => {
    if (!w) return;
    clearInterval(vigia); espelhoTema?.disconnect(); espelhoTema = null;
    tirarBusca();
    app.appendChild(painel);
    app.classList.remove('painel-fora');
    botao.textContent = 'Painel em nova janela'; botao.setAttribute('aria-pressed', 'false');
    const x = w; w = null;
    if (!x.closed) x.close();
  };

  const destacar = () => {
    if (w && !w.closed) { w.focus(); return; }
    const nova = window.open('', 'radar-painel-tecnico', 'popup,width=440,height=900');
    if (!nova) { botao.title = 'O navegador bloqueou a janela nova: permita pop-ups para esta página.'; botao.textContent = 'Pop-up bloqueado'; return; }
    w = nova;
    const nd = nova.document;
    nd.open(); nd.write('<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><title>Painel técnico — Radar APP e ACC</title></head><body></body></html>'); nd.close();
    const base = nd.createElement('base'); base.href = location.href; nd.head.appendChild(base);
    for (const el of document.querySelectorAll('style, link[rel="stylesheet"]')) nd.head.appendChild(nd.importNode(el, true));
    const extra = nd.createElement('style');
    extra.textContent = 'body{overflow:auto}#painel{height:100vh;border-left:0}.pj-barra{display:flex;gap:8px;align-items:center;padding:6px 12px;border-bottom:1px solid var(--ln);background:var(--pn);position:sticky;top:0;z-index:2}';
    nd.head.appendChild(extra);
    // tema: variáveis e classes da raiz acompanham a janela principal
    const copiarRaiz = () => { for (const a of ['style', 'class', 'data-tema']) { const v = document.documentElement.getAttribute(a); if (v === null) nd.documentElement.removeAttribute(a); else nd.documentElement.setAttribute(a, v); } nd.body.className = document.body.className; };
    copiarRaiz();
    espelhoTema = new MutationObserver(copiarRaiz);
    espelhoTema.observe(document.documentElement, { attributes: true }); espelhoTema.observe(document.body, { attributes: true });
    const barra = nd.createElement('div'); barra.className = 'pj-barra';
    barra.innerHTML = '<strong>Painel técnico</strong><button type="button" id="pjVoltar">Voltar o painel para o lado do radar</button>';
    nd.body.appendChild(barra);
    nd.body.appendChild(painel);   // adota o nó: ouvintes e estado continuam os da janela principal
    instalarBusca(nd);
    app.classList.add('painel-fora');
    botao.textContent = 'Painel destacado — voltar'; botao.setAttribute('aria-pressed', 'true');
    nd.getElementById('pjVoltar')!.addEventListener('click', voltar);
    nova.addEventListener('pagehide', voltar);
    vigia = window.setInterval(() => { if (w?.closed) voltar(); }, 1000);
  };

  botao.addEventListener('click', () => (w && !w.closed ? voltar() : destacar()));
  window.addEventListener('pagehide', () => { if (w && !w.closed) w.close(); });
  return { destacado: () => !!w && !w.closed, voltar };
}
