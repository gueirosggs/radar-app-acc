/**
 * Escopo da estação do pseudopiloto (Canvas 2D). Não roda simulação: desenha o estado que a tela do controlador
 * publica a cada 1 s (`alvos` e `itens`, core/pseudopiloto.ts).
 *
 * Por quê: o pseudopiloto precisa ver as aeronaves que pilota para achar a que o controlador chamou, clicar na
 * etiqueta e conferir o efeito do comando (pedido do idealizador, 10/12/2026). Sem console humano ("modo
 * simulado") mostra o movimento automático de todas as aeronaves.
 *
 * Camadas: fundo fora da tela (costa, setores do espaço em uso, aeródromos), refeito só quando a vista muda; por
 * quadro: rastros (1 posição a cada `RASTRO_S`, últimas `RASTRO_N`), alvos, linha de projeção de 1 min e etiquetas.
 * Cores do tema "Sala iluminada", padrão da tela do controlador (view2d/temas.ts); mesma rotação (norte magnético no
 * alto) e mesmo desenho de alvo, linha de projeção e etiqueta (view2d/tela.ts), para o pseudopiloto e o controlador
 * verem a mesma imagem.
 * Minhas (posição desta estação e excedentes): preto, etiqueta de 3 linhas, clicável. As demais: esmaecidas,
 * etiqueta de 2 linhas; as de outra posição na mesma frequência levam a posição (P1, P3…).
 * Interação: clique na etiqueta ou no alvo = escolhe; novo clique na etiqueta da escolhida = gira a etiqueta
 * (8 posições); roda = zoom no cursor; arrastar = mover; duplo clique = enquadrar as minhas.
 */
import { ESPACOS, AERODROMOS } from '../core/cenario';
import { PROJ_CRCEA_SE, paraNM } from '../core/projection';
import { EXCEDENTE, type Alvo, type ItemPiloto } from '../core/pseudopiloto';
import { COSTA, ORGAOS_MAPA } from './tela';
import { TEMAS } from './temas';

/** minha = desta posição (ou excedente); outra = de outra posição na frequência; auto = fora da frequência (automática). */
export type Papel = 'minha' | 'outra' | 'auto';
export interface Marca { a: Alvo; papel: Papel; it?: ItemPiloto }
/** Rastro: 1 posição a cada 5 s, as 5 últimas (≈ a varredura de 4,5 s da tela do controlador). Escolha de projeto. */
export const RASTRO_S = 5, RASTRO_N = 5;
/** Linha de projeção: 1 min de voo, como o padrão da tela do controlador (`projecaoMin: 1`, main.ts). */
export const PROJECAO_MIN = 1;
const FONTE = '12px ui-monospace,Menlo,Consolas,monospace', FONTE_B = 'bold 12px ui-monospace,Menlo,Consolas,monospace';
const PESO: Record<Papel, number> = { auto: 0, outra: 1, minha: 2 };
const fl3 = (ft: number) => String(Math.max(0, Math.round(ft / 100))).padStart(3, '0');
const tres = (n: number) => String(((Math.round(n) % 360) + 360) % 360).padStart(3, '0');

/** Linhas da etiqueta. Minha: indicativo · nível (↑↓ e nível autorizado) · proa magnética (→ instruída) e IAS. Demais: indicativo · nível e GS/10. */
export function linhasMarca(m: Marca): string[] {
  const { a, it, papel } = m;
  if (papel === 'minha' && it) {
    const seta = it.vsFpm > 0 ? '↑' : it.vsFpm < 0 ? '↓' : ' ';
    const cfl = it.cfl !== null && Math.abs(it.cfl * 100 - it.altFt) > 50 ? String(it.cfl).padStart(3, '0') : '';
    return [`${a.id}${it.posicao === EXCEDENTE ? ' EXC' : ''}`, `${fl3(it.altFt)}${seta}${cfl}`,
      `P${tres(it.proa)}${Math.abs(it.proa - it.proaAlvo) > 1 ? '→' + tres(it.proaAlvo) : ''} ${it.casKt}`];
  }
  return [`${a.id}${papel === 'outra' && it ? ' ' + it.posicao : ''}`, `${String(Math.round(a.fl)).padStart(3, '0')} ${String(Math.round(a.gs / 10)).padStart(2, '0')}`];
}

export class EscopoPiloto {
  private ctx: CanvasRenderingContext2D;
  private fundo = document.createElement('canvas');
  private fundoSujo = true;
  private W = 1; private H = 1; private dpr = 1;
  /** Centro da vista (NM) e escala (px/NM). */
  cx = -40; cy = -10; esc = 1.5;
  /** Rotação da imagem (graus, horário): declinação W → norte magnético no alto, como a tela do controlador. */
  private rot = 0;
  private espaco = '';
  private marcas: Marca[] = [];
  /** Aeronave escolhida (anel de seleção). */
  sel: string | null = null;
  private caixas: { id: string; x: number; y: number; w: number; h: number }[] = [];
  private pontos: { id: string; x: number; y: number }[] = [];
  private rastros = new Map<string, { x: number; y: number }[]>();
  private tRastro = -Infinity;
  private posEtq = new Map<string, number>();
  private enquadrou = false;
  private tinhaMinhas = false;
  private quadro = 0;
  private tema = TEMAS.iluminada;
  /** Clique numa aeronave (alvo ou etiqueta). */
  aoClicar: (id: string) => void = () => {};
  /** Legenda: nome da posição desta estação. */
  posicao = '';

  constructor(private cv: HTMLCanvasElement) {
    this.ctx = cv.getContext('2d')!;
    (cv as HTMLCanvasElement & { escopo?: EscopoPiloto }).escopo = this;   // diagnóstico e teste de ponta a ponta
    new ResizeObserver(() => { this.redimensionar(); this.desenhar(); }).observe(cv);
    this.redimensionar(); this.eventos();
  }

  // ---------- coordenadas (as mesmas de view2d/tela.ts) ----------
  private get cs() { const r = this.rot * Math.PI / 180; return [Math.cos(r), Math.sin(r)] as const; }
  sx = (x: number, y: number) => { const [c, s] = this.cs; return this.W / 2 + ((x - this.cx) * c + (y - this.cy) * s) * this.esc; };
  sy = (x: number, y: number) => { const [c, s] = this.cs; return this.H / 2 - (-(x - this.cx) * s + (y - this.cy) * c) * this.esc; };
  private desloc(dpx: number, dpy: number) { const [c, s] = this.cs, u = dpx / this.esc, v = -dpy / this.esc; return { dx: u * c - v * s, dy: u * s + v * c }; }
  private mundo(px: number, py: number) { const d = this.desloc(px - this.W / 2, py - this.H / 2); return { x: this.cx + d.dx, y: this.cy + d.dy }; }

  private redimensionar() {
    const r = this.cv.getBoundingClientRect();
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.W = Math.max(1, r.width); this.H = Math.max(1, r.height);
    for (const c of [this.cv, this.fundo]) { c.width = Math.round(this.W * this.dpr); c.height = Math.round(this.H * this.dpr); }
    this.fundoSujo = true;
  }
  private pedirQuadro() { if (!this.quadro) this.quadro = requestAnimationFrame(() => { this.quadro = 0; this.desenhar(); }); }

  /** Novo estado (1 s): marcas, rastros e, na primeira vez com aeronaves, o enquadramento. */
  atualizar(tS: number, marcas: Marca[], declW: number, espaco: string) {
    if (declW !== this.rot) { this.rot = declW; this.fundoSujo = true; }
    if (espaco !== this.espaco) { this.espaco = espaco; this.fundoSujo = true; }
    this.marcas = marcas;
    if (tS < this.tRastro) { this.rastros.clear(); this.tRastro = -Infinity; }   // cenário novo: o relógio voltou
    if (tS - this.tRastro >= RASTRO_S) {
      this.tRastro = tS;
      const vivas = new Set(marcas.map(m => m.a.id));
      for (const id of [...this.rastros.keys()]) if (!vivas.has(id)) this.rastros.delete(id);
      for (const m of marcas) { const r = this.rastros.get(m.a.id) ?? []; r.push({ x: m.a.x, y: m.a.y }); if (r.length > RASTRO_N) r.shift(); this.rastros.set(m.a.id, r); }
    }
    // enquadra na primeira vez e quando a posição passa a ter aeronaves (modo simulado → manual, troca de posição)
    const temMinhas = marcas.some(m => m.papel === 'minha');
    if ((!this.enquadrou && marcas.length) || (temMinhas && !this.tinhaMinhas)) { this.enquadrou = true; this.enquadrar(); }
    this.tinhaMinhas = temMinhas;
    this.desenhar();
  }

  /** Enquadra as minhas (sem minhas: todas), com margem para as etiquetas; mínimo de 20 NM. */
  enquadrar() {
    const minhas = this.marcas.filter(m => m.papel === 'minha'), base = (minhas.length ? minhas : this.marcas).map(m => m.a);
    if (!base.length) return;
    const [c, s] = this.cs, us = base.map(p => p.x * c + p.y * s), vs = base.map(p => -p.x * s + p.y * c);
    const u0 = Math.min(...us), u1 = Math.max(...us), v0 = Math.min(...vs), v1 = Math.max(...vs), uc = (u0 + u1) / 2, vc = (v0 + v1) / 2;
    this.cx = uc * c - vc * s; this.cy = uc * s + vc * c;
    this.esc = Math.max(0.3, Math.min(12, Math.min((this.W - 180) / Math.max(u1 - u0, 20), (this.H - 120) / Math.max(v1 - v0, 20))));
    this.fundoSujo = true;
  }
  /** Traz a aeronave para a vista, se estiver fora (escolha pela lista ou pelo teclado). */
  mostrar(id: string) {
    const m = this.marcas.find(k => k.a.id === id); if (!m) return;
    const X = this.sx(m.a.x, m.a.y), Y = this.sy(m.a.x, m.a.y);
    if (X < 40 || Y < 40 || X > this.W - 120 || Y > this.H - 60) { this.cx = m.a.x; this.cy = m.a.y; this.fundoSujo = true; }
  }

  /** Etiquetas desenhadas (px na tela) e marcas atuais: diagnóstico e teste de ponta a ponta. */
  etiquetas() { return this.caixas.map(b => ({ ...b })); }
  papeis() { return this.marcas.map(m => ({ id: m.a.id, papel: m.papel })); }

  // ---------- interação ----------
  /** Aeronave sob o cursor: etiqueta (as desenhadas por último, por cima, primeiro) ou alvo a até 12 px. */
  aeronaveEm(px: number, py: number): string | null {
    const c = this.caixaEm(px, py); if (c) return c;
    let melhor: string | null = null, dm = 12;
    for (const p of this.pontos) { const d = Math.hypot(p.x - px, p.y - py); if (d < dm) { dm = d; melhor = p.id; } }
    return melhor;
  }
  private caixaEm(px: number, py: number): string | null {
    for (let k = this.caixas.length - 1; k >= 0; k--) { const b = this.caixas[k]; if (px >= b.x && px <= b.x + b.w && py >= b.y && py <= b.y + b.h) return b.id; }
    return null;
  }
  private eventos() {
    const cv = this.cv;
    let arr: { px: number; py: number; cx: number; cy: number; moveu: boolean } | null = null;
    const pos = (e: MouseEvent) => { const r = cv.getBoundingClientRect(); return { px: e.clientX - r.left, py: e.clientY - r.top }; };
    cv.addEventListener('pointerdown', e => { if (e.button !== 0) return; arr = { ...pos(e), cx: this.cx, cy: this.cy, moveu: false }; cv.setPointerCapture?.(e.pointerId); });
    cv.addEventListener('pointermove', e => {
      const p = pos(e);
      if (!arr) { cv.style.cursor = this.aeronaveEm(p.px, p.py) ? 'pointer' : 'grab'; return; }
      const dx = p.px - arr.px, dy = p.py - arr.py;
      if (!arr.moveu && Math.hypot(dx, dy) < 4) return;
      arr.moveu = true; const d = this.desloc(dx, dy); this.cx = arr.cx - d.dx; this.cy = arr.cy - d.dy; this.fundoSujo = true; this.pedirQuadro();
    });
    cv.addEventListener('pointerup', e => {
      const a = arr; arr = null; if (!a || a.moveu) return;
      const p = pos(e), id = this.aeronaveEm(p.px, p.py); if (!id) return;
      if (id === this.sel && this.caixaEm(p.px, p.py) === id) { this.posEtq.set(id, ((this.posEtq.get(id) ?? 1) + 1) % 8); this.desenhar(); return; }
      this.aoClicar(id);
    });
    cv.addEventListener('pointercancel', () => { arr = null; });
    cv.addEventListener('wheel', e => {
      e.preventDefault();
      const p = pos(e), antes = this.mundo(p.px, p.py);
      this.esc = Math.max(0.3, Math.min(40, this.esc * Math.exp(-e.deltaY * 0.0015)));
      const depois = this.mundo(p.px, p.py); this.cx += antes.x - depois.x; this.cy += antes.y - depois.y; this.fundoSujo = true; this.pedirQuadro();
    }, { passive: false });
    cv.addEventListener('dblclick', e => { e.preventDefault(); this.enquadrar(); this.desenhar(); });
  }

  // ---------- desenho ----------
  private desenharFundo() {
    const c = this.fundo.getContext('2d')!, t = this.tema;
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    c.fillStyle = t.fundo; c.fillRect(0, 0, this.W, this.H);
    const linha = (pts: { x: number; y: number }[], fechar: boolean) => {
      c.beginPath(); pts.forEach((p, i) => (i ? c.lineTo(this.sx(p.x, p.y), this.sy(p.x, p.y)) : c.moveTo(this.sx(p.x, p.y), this.sy(p.x, p.y))));
      if (fechar) c.closePath(); c.stroke();
    };
    c.strokeStyle = t.costa; c.lineWidth = 1.2; linha(COSTA, false);
    // setores do espaço em uso: só contorno (o pseudopiloto não controla; serve de referência)
    const vols = (ESPACOS.find(e => e.id === this.espaco) ?? ESPACOS[0]).volumes;
    c.lineWidth = 1;
    for (const v of vols) {
      const org = v.props.orgao.split(' ')[0];
      if (!ORGAOS_MAPA.includes(org) || v.props.nome.includes('(complemento)')) continue;
      c.strokeStyle = t.volume[org] ?? t.mapa; c.setLineDash(v.props.ilustrativo ? [6, 5] : []);
      for (const anel of v.aneis) linha(anel, true);
    }
    c.setLineDash([]);
    // aeródromos
    c.fillStyle = t.costa; c.font = '11px system-ui,sans-serif'; c.textBaseline = 'middle';
    for (const a of AERODROMOS) {
      const p = paraNM(PROJ_CRCEA_SE, a.arp.lat, a.arp.lon), X = this.sx(p.x, p.y), Y = this.sy(p.x, p.y);
      c.fillRect(X - 3, Y - 3, 6, 6); if (this.esc >= 0.8) c.fillText(a.icao, X + 6, Y);
    }
    c.textBaseline = 'alphabetic';
  }

  desenhar() {
    if (this.fundoSujo) { this.desenharFundo(); this.fundoSujo = false; }
    const c = this.ctx;
    c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(this.fundo, 0, 0);
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    c.textBaseline = 'top';
    this.caixas = []; this.pontos = [];
    const ordem = [...this.marcas].sort((u, v) => PESO[u.papel] - PESO[v.papel] || Number(u.a.id === this.sel) - Number(v.a.id === this.sel));
    for (const m of ordem) this.desenharMarca(c, m);
    this.legenda(c);
    c.textBaseline = 'alphabetic';
  }

  private desenharMarca(c: CanvasRenderingContext2D, m: Marca) {
    const t = this.tema, a = m.a, X = this.sx(a.x, a.y), Y = this.sy(a.x, a.y);
    if (X < -100 || Y < -80 || X > this.W + 100 || Y > this.H + 80) return;
    const minha = m.papel === 'minha', cor = minha ? t.rotulo : t.esmaecido;
    c.fillStyle = cor; c.strokeStyle = cor;
    // rastro: posições anteriores, cada vez menores
    const r = this.rastros.get(a.id) ?? [];
    r.forEach((p, k) => { const q = 1 + k * 0.3; c.globalAlpha = 0.35 + 0.1 * k; c.fillRect(this.sx(p.x, p.y) - q, this.sy(p.x, p.y) - q, 2 * q, 2 * q); });
    c.globalAlpha = 1;
    // alvo e linha de projeção (GS × 1 min, na proa verdadeira + rotação da imagem)
    c.lineWidth = minha ? 1.6 : 1;
    c.beginPath(); c.arc(X, Y, minha ? 4 : 3, 0, Math.PI * 2); minha ? c.fill() : c.stroke();
    const L = a.gs / 60 * PROJECAO_MIN * this.esc, rp = (a.rumo + this.rot) * Math.PI / 180;
    c.beginPath(); c.moveTo(X, Y); c.lineTo(X + L * Math.sin(rp), Y - L * Math.cos(rp)); c.stroke();
    this.pontos.push({ id: a.id, x: X, y: Y });
    // etiqueta com linha-guia (direção k×45° a partir do alto; padrão k = 1, nordeste)
    const lin = linhasMarca(m);
    c.font = FONTE;
    const larg = Math.max(...lin.map(s => c.measureText(s).width)), alt = lin.length * 13;
    const k = this.posEtq.get(a.id) ?? 1, ang = k * Math.PI / 4, dx = Math.sin(ang), dy = -Math.cos(ang);
    const ex = X + dx * (22 + larg / 2) - larg / 2, ey = Y + dy * (18 + alt / 2) - alt / 2;
    const gx = Math.min(Math.max(X, ex - 2), ex + larg + 2), gy = Math.min(Math.max(Y, ey), ey + alt);
    c.beginPath(); c.moveTo(X + dx * 4, Y + dy * 4); c.lineTo(gx, gy); c.lineWidth = 1; c.stroke();
    this.caixas.push({ id: a.id, x: ex - 3, y: ey - 2, w: larg + 6, h: alt + 4 });
    lin.forEach((s, i) => {
      // pedido do piloto a falar: caixa "cautela" atrás do indicativo (mesma caixa da tela do controlador)
      const cx = i === 0 && minha && m.it?.pedido ? t.caixas?.cautela : undefined;
      if (cx) { c.fillStyle = cx.fundo; c.fillRect(ex - 2, ey - 1, c.measureText(s).width + 4, 14); c.fillStyle = cx.texto; }
      c.font = i === 0 && minha ? FONTE_B : FONTE;
      c.fillText(s, ex, ey + i * 13); c.fillStyle = cor;
    });
    if (a.id === this.sel) { c.strokeStyle = t.selecao; c.lineWidth = 2; c.beginPath(); c.arc(X, Y, 11, 0, Math.PI * 2); c.stroke(); }
  }

  private legenda(c: CanvasRenderingContext2D) {
    const t = this.tema, n = this.marcas.filter(m => m.papel === 'minha').length;
    const itens: [string, boolean][] = [[`minhas${this.posicao ? ' (' + this.posicao + ')' : ''}: ${n}`, true], ['demais (outra posição ou automáticas)', false]];
    c.font = FONTE; c.textBaseline = 'middle';
    const w = Math.max(...itens.map(([s]) => c.measureText(s).width)) + 30;
    c.fillStyle = 'rgba(155,155,155,0.85)'; c.fillRect(6, 6, w, 50);
    itens.forEach(([s, minha], i) => {
      const y = 17 + i * 15, cor = minha ? t.rotulo : t.esmaecido;
      c.fillStyle = cor; c.strokeStyle = cor; c.lineWidth = minha ? 1.6 : 1;
      c.beginPath(); c.arc(16, y, minha ? 4 : 3, 0, Math.PI * 2); minha ? c.fill() : c.stroke();
      c.fillText(s, 26, y);
    });
    c.fillStyle = t.esmaecido; c.fillText(this.rot ? `norte magnético no alto (${this.rot}° W)` : 'norte verdadeiro no alto', 12, 47);
  }
}
