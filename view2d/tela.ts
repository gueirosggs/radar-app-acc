/**
 * Tela 2D estilo STARS em Canvas 2D (prompt principal, REQUISITOS — 2D).
 * Lê só o estado da Simulacao (fonte única com o 3D); não altera o motor, exceto pela seleção.
 *
 * Camadas: fundo (costa, volumes, pistas, anéis) em canvas fora da tela, redesenhado só quando a vista
 * muda; por quadro: rastros, alvos, linhas de projeção, etiquetas, anel de seleção, régua.
 * Interação: roda = zoom no cursor; arrastar = pan; clique (alvo ou etiqueta) = seleciona; Shift+arrastar = régua;
 * botão direito = menu de alterações (onMenu); duplo clique na etiqueta = gira a etiqueta (8 posições).
 */
import { type Simulacao, type Trafego, VOLUMES, AERODROMOS, PISTAS_EM_USO, cabeceira, naFinal } from '../core/cenario';
import { PROJ_CRCEA_SE, paraNM } from '../core/projection';
import { linhasEtiqueta } from '../core/etiqueta';
import { rumo as rumoNM, norm360 } from '../core/geo';
import coastRaw from '../data/coast.geojson?raw';
import { type Tema, type EstadoCaixa, piscaAceso } from './temas';

export interface OpcoesTela {
  tema: Tema;
  console: string | null;      // APP-SP | APP-RJ | ACC-CW | ACC-BS | null (todas em destaque)
  estendida: boolean;
  projecaoMin: number;         // comprimento da linha de projeção (min de voo)
  aneisNm: number;             // espaçamento dos anéis de distância
  centroAneis: string;         // ICAO do centro dos anéis
}

const COSTA = (JSON.parse(coastRaw).features[0].geometry.coordinates as number[][]).map(([lon, lat]) => paraNM(PROJ_CRCEA_SE, lat, lon));

export class Tela2D {
  readonly cv: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private fundo = document.createElement('canvas');
  private fundoSujo = true;
  // vista: centro em NM e escala px/NM
  cx = -20; cy = -10; esc = 2.6;
  dpr = 1; W = 0; H = 0;
  selecionada: string | null = null;
  private regua: { x0: number; y0: number; x1: number; y1: number } | null = null;
  onSelecionar: (id: string | null) => void = () => {};
  /** Botão direito sobre um alvo ou etiqueta: abre o menu de alterações (ui/menu_contexto.ts). */
  onMenu: (id: string, clientX: number, clientY: number) => void = () => {};
  /**
   * Posição da etiqueta em volta do alvo, por aeronave: 0 = norte, 1 = nordeste (padrão), … 7 = noroeste
   * (passos de 45°). Duplo clique na etiqueta gira para a próxima, para tirar sobreposição.
   */
  readonly posEtiqueta = new Map<string, number>();
  /** Retângulos das etiquetas do último quadro (px), para clique, duplo clique e menu. */
  private caixasEtiqueta: { id: string; x: number; y: number; w: number; h: number }[] = [];

  constructor(cv: HTMLCanvasElement, public sim: Simulacao, public op: OpcoesTela) {
    this.cv = cv; this.ctx = cv.getContext('2d')!;
    new ResizeObserver(() => this.redimensionar()).observe(cv);
    this.redimensionar(); this.eventos();
  }

  invalidarFundo() { this.fundoSujo = true; }

  // ---------- coordenadas ----------
  sx = (x: number) => this.W / 2 + (x - this.cx) * this.esc;
  sy = (y: number) => this.H / 2 - (y - this.cy) * this.esc;
  mx = (px: number) => this.cx + (px - this.W / 2) / this.esc;
  my = (py: number) => this.cy - (py - this.H / 2) / this.esc;

  private redimensionar() {
    const r = this.cv.getBoundingClientRect();
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.W = Math.max(1, r.width); this.H = Math.max(1, r.height);
    for (const c of [this.cv, this.fundo]) { c.width = Math.round(this.W * this.dpr); c.height = Math.round(this.H * this.dpr); }
    this.fundoSujo = true;
  }

  // ---------- interação ----------
  private eventos() {
    const cv = this.cv;
    let arr: { px: number; py: number; cx: number; cy: number; moveu: boolean; regua: boolean } | null = null;
    const pos = (e: PointerEvent | WheelEvent | MouseEvent) => { const r = cv.getBoundingClientRect(); return { px: e.clientX - r.left, py: e.clientY - r.top }; };
    // botão direito: menu de alterações da aeronave sob o cursor (alvo ou etiqueta)
    cv.addEventListener('contextmenu', e => {
      e.preventDefault();
      const { px, py } = pos(e), id = this.etiquetaEm(px, py) ?? this.maisProxima(px, py);
      if (id) { this.selecionar(id); this.onMenu(id, e.clientX, e.clientY); }
    });
    // duplo clique na etiqueta: gira a etiqueta em volta do alvo (8 posições)
    cv.addEventListener('dblclick', e => {
      const { px, py } = pos(e), id = this.etiquetaEm(px, py); if (!id) return;
      this.girarEtiqueta(id);
    });
    cv.addEventListener('wheel', e => {
      e.preventDefault();
      const { px, py } = pos(e), x = this.mx(px), y = this.my(py);
      this.esc = Math.min(40, Math.max(0.6, this.esc * Math.exp(-e.deltaY * 0.0015)));
      this.cx = x - (px - this.W / 2) / this.esc; this.cy = y + (py - this.H / 2) / this.esc;
      this.fundoSujo = true;
    }, { passive: false });
    cv.addEventListener('pointerdown', e => {
      const { px, py } = pos(e); cv.setPointerCapture(e.pointerId);
      if (e.button === 2) return;   // botão direito: menu (contextmenu); régua só com Shift + arrastar
      const regua = e.shiftKey;
      arr = { px, py, cx: this.cx, cy: this.cy, moveu: false, regua };
      if (regua) this.regua = { x0: this.mx(px), y0: this.my(py), x1: this.mx(px), y1: this.my(py) };
    });
    cv.addEventListener('pointermove', e => {
      if (!arr) return;
      const { px, py } = pos(e);
      if (Math.hypot(px - arr.px, py - arr.py) > 4) arr.moveu = true;
      if (arr.regua && this.regua) { this.regua.x1 = this.mx(px); this.regua.y1 = this.my(py); return; }
      if (arr.moveu) { this.cx = arr.cx - (px - arr.px) / this.esc; this.cy = arr.cy + (py - arr.py) / this.esc; this.fundoSujo = true; }
    });
    cv.addEventListener('pointerup', e => {
      if (!arr) return;
      const { px, py } = pos(e);
      if (!arr.moveu && !arr.regua) { this.selecionar(this.etiquetaEm(px, py) ?? this.maisProxima(px, py)); }
      if (arr.regua && !arr.moveu) this.regua = null;   // clique simples com Shift apaga a régua
      arr = null;
    });
    // teclado: Esc limpa seleção e régua; +/- zoom
    cv.tabIndex = 0;
    cv.addEventListener('keydown', e => {
      if (e.key === 'Escape') { this.selecionar(null); this.regua = null; }
      if (e.key === '+' || e.key === '=') { this.esc = Math.min(40, this.esc * 1.25); this.fundoSujo = true; }
      if (e.key === '-') { this.esc = Math.max(0.6, this.esc / 1.25); this.fundoSujo = true; }
      // handoff da selecionada pelo console do operador: A aceita, H oferece ao próximo previsto, T transfere a comunicação
      const op = this.sim.cfg.operador, tr = this.sim.trafegos.find(t => t.a.id === this.selecionada);
      if (op && tr) {
        const k = e.key.toLowerCase();
        if (k === 'a') this.sim.handoff(tr.a.id, 'aceitar', op);
        if (k === 'h' && tr.proximo) this.sim.handoff(tr.a.id, 'oferecer', op, tr.proximo.orgao);
        if (k === 't') this.sim.handoff(tr.a.id, 'transferirCom', op);
        if ('aht'.includes(k)) this.onSelecionar(tr.a.id);
      }
    });
  }

  selecionar(id: string | null) { this.selecionada = id; this.onSelecionar(id); }

  /** Gira a etiqueta da aeronave para a próxima posição (sentido horário, 45°). */
  girarEtiqueta(id: string) { this.posEtiqueta.set(id, ((this.posEtiqueta.get(id) ?? 1) + 1) % 8); }

  /** Aeronave cuja etiqueta contém o ponto (px), a de cima primeiro. */
  etiquetaEm(px: number, py: number): string | null {
    for (let k = this.caixasEtiqueta.length - 1; k >= 0; k--) {
      const b = this.caixasEtiqueta[k];
      if (px >= b.x && px <= b.x + b.w && py >= b.y && py <= b.y + b.h) return b.id;
    }
    return null;
  }

  private maisProxima(px: number, py: number): string | null {
    let melhor: string | null = null, dm = 14;
    for (const tr of this.sim.trafegos) {
      const p = this.sim.plotes.get(tr.a.id)?.at(-1); if (!p) continue;
      const d = Math.hypot(this.sx(p.x) - px, this.sy(p.y) - py);
      if (d < dm) { dm = d; melhor = tr.a.id; }
    }
    return melhor;
  }

  centrarEm(icao: string) { const a = AERODROMOS.find(x => x.icao === icao); if (!a) return; const p = paraNM(PROJ_CRCEA_SE, a.arp.lat, a.arp.lon); this.cx = p.x; this.cy = p.y; this.fundoSujo = true; }

  // ---------- fundo ----------
  private desenharFundo() {
    const c = this.fundo.getContext('2d')!, t = this.op.tema;
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    c.fillStyle = t.fundo; c.fillRect(0, 0, this.W, this.H);
    // anéis de distância
    const ca = AERODROMOS.find(a => a.icao === this.op.centroAneis);
    if (ca && this.op.aneisNm > 0) {
      const p = paraNM(PROJ_CRCEA_SE, ca.arp.lat, ca.arp.lon);
      c.strokeStyle = t.aneis; c.lineWidth = 1; c.fillStyle = t.mapa; c.font = '11px ui-monospace,Menlo,Consolas,monospace';
      for (let r = this.op.aneisNm; r <= 300; r += this.op.aneisNm) {
        c.beginPath(); c.arc(this.sx(p.x), this.sy(p.y), r * this.esc, 0, Math.PI * 2); c.stroke();
        if (r * this.esc > 30) c.fillText(String(r), this.sx(p.x) + 3, this.sy(p.y) - r * this.esc - 3);
      }
    }
    // costa
    c.strokeStyle = t.costa; c.lineWidth = 1.2; c.beginPath();
    COSTA.forEach((p, i) => (i ? c.lineTo(this.sx(p.x), this.sy(p.y)) : c.moveTo(this.sx(p.x), this.sy(p.y)))); c.stroke();
    // volumes (tracejados: ilustrativos)
    c.lineWidth = 1.4;
    // cor do órgão; setores (ex.: "APP-SP S1", variante TMA-SP 2000) herdam a cor do órgão ("APP-SP")
    const cor = (o: string) => t.volume[o] ?? t.volume[o.split(' ')[0]] ?? t.mapa;
    const rotulos: { x: number; y: number }[] = [];
    for (const v of VOLUMES) {
      c.strokeStyle = cor(v.props.orgao); c.setLineDash(v.props.ilustrativo ? [6, 5] : []);
      for (const anel of v.aneis) { c.beginPath(); anel.forEach((p, i) => (i ? c.lineTo(this.sx(p.x), this.sy(p.y)) : c.moveTo(this.sx(p.x), this.sy(p.y)))); c.closePath(); c.stroke(); }
      const a = v.aneis[0], mxp = a.reduce((s, p) => s + p.x, 0) / a.length, myp = Math.max(...a.map(p => p.y));
      if (v.props.orgao.startsWith('APP') || v.props.delegavel) {
        c.fillStyle = cor(v.props.orgao); c.font = '12px system-ui,sans-serif';
        // volumes empilhados (mesmo contorno, faixas de altitude diferentes): rótulos um abaixo do outro
        const lx = this.sx(mxp) - 40; let ly = this.sy(myp) + 16;
        while (rotulos.some(r => Math.abs(r.x - lx) < 120 && Math.abs(r.y - ly) < 14)) ly += 14;
        rotulos.push({ x: lx, y: ly });
        c.fillText(`${v.props.nome} ${Math.round(v.props.piso_ft / 100).toString().padStart(3, '0')}–${Math.round(v.props.teto_ft / 100)}`, lx, ly);
      }
    }
    c.setLineDash([]);
    // pistas e eixo estendido das pistas em uso (marcas a cada 5 NM até 15 NM)
    c.font = '11px system-ui,sans-serif';
    for (const a of AERODROMOS) {
      if (a.icao === 'SBBR') continue;   // referência ATM 015, fora da área
      const cab = a.cabeceiras;
      c.strokeStyle = t.mapa; c.lineWidth = 2;
      for (let i = 0; i + 1 < cab.length; i += 2) {
        const p = paraNM(PROJ_CRCEA_SE, cab[i].lat, cab[i].lon), q = paraNM(PROJ_CRCEA_SE, cab[i + 1].lat, cab[i + 1].lon);
        c.beginPath(); c.moveTo(this.sx(p.x), this.sy(p.y)); c.lineTo(this.sx(q.x), this.sy(q.y)); c.stroke();
      }
      const arp = paraNM(PROJ_CRCEA_SE, a.arp.lat, a.arp.lon);
      c.fillStyle = t.mapa; c.fillText(a.icao, this.sx(arp.x) + 6, this.sy(arp.y) + 14);
      const rwy = PISTAS_EM_USO[a.icao];
      if (rwy) {
        const th = cabeceira(a.icao, rwy), f = naFinal(th, 15);
        c.lineWidth = 1; c.setLineDash([2, 4]);
        c.beginPath(); c.moveTo(this.sx(th.x), this.sy(th.y)); c.lineTo(this.sx(f.x), this.sy(f.y)); c.stroke(); c.setLineDash([]);
        for (const d of [5, 10, 15]) { const m = naFinal(th, d); c.fillRect(this.sx(m.x) - 1.5, this.sy(m.y) - 1.5, 3, 3); }
      }
    }
    // aviso permanente (prompt principal: polígonos ilustrativos marcados na interface)
    c.fillStyle = t.esmaecido; c.font = '12px system-ui,sans-serif';   // legível (≥ 3:1), não cor de mapa
    c.fillText('ESPAÇO AÉREO E COSTA ILUSTRATIVOS · TRÁFEGO FICTÍCIO · NÃO USAR PARA OPERAÇÃO', 12, this.H - 12);
    this.fundoSujo = false;
  }

  // ---------- quadro ----------
  desenhar() {
    if (this.fundoSujo) this.desenharFundo();
    const c = this.ctx, t = this.op.tema;
    c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(this.fundo, 0, 0);
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    const emPerda = new Set<string>(), emPrevisto = new Set<string>();
    for (const al of this.sim.alertasSTCA) for (const id of [al.a, al.b]) (al.nivel === 'perda' ? emPerda : emPrevisto).add(id);
    for (const al of this.sim.alertasEsteira) emPrevisto.add(al.seguidor);
    const fonte = '12px ui-monospace,Menlo,Consolas,monospace';
    c.font = fonte; c.textBaseline = 'top';
    // esmaecidas primeiro, destaque por cima
    const ordem = [...this.sim.trafegos].sort((u, v) => Number(this.destaque(u)) - Number(this.destaque(v)));
    this.caixasEtiqueta = [];
    for (const tr of ordem) {
      const h = this.sim.plotes.get(tr.a.id); if (!h?.length) continue;
      const p = h[h.length - 1], X = this.sx(p.x), Y = this.sy(p.y);
      if (X < -80 || Y < -60 || X > this.W + 80 || Y > this.H + 60) continue;
      const dest = this.destaque(tr);
      const cor = emPerda.has(tr.a.id) ? t.alerta : emPrevisto.has(tr.a.id) ? t.previsto : dest ? t.rotulo : t.esmaecido;
      c.fillStyle = cor; c.strokeStyle = cor;
      // rastro: 5 plotes anteriores, cada vez menores
      for (let k = 0; k < h.length - 1; k++) { const r = 1 + k * 0.35; c.globalAlpha = 0.35 + 0.1 * k; c.fillRect(this.sx(h[k].x) - r, this.sy(h[k].y) - r, 2 * r, 2 * r); }
      c.globalAlpha = 1;
      // alvo
      c.lineWidth = dest ? 1.6 : 1;
      c.beginPath(); c.arc(X, Y, dest ? 4 : 3, 0, Math.PI * 2); dest ? c.fill() : c.stroke();
      // linha de projeção: GS × tempo, na proa
      const L = p.gsKt / 60 * this.op.projecaoMin * this.esc, rp = p.proa * Math.PI / 180;
      c.beginPath(); c.moveTo(X, Y); c.lineTo(X + L * Math.sin(rp), Y - L * Math.cos(rp)); c.stroke();
      // etiqueta com linha-guia
      const lin = linhasEtiqueta({ indicativo: tr.a.id, altFt: p.altFt, gsKt: p.gsKt, vsFpm: p.vsFpm, cfl: tr.a.cfl, tipo: tr.a.tipo, esteira: tr.a.esteira }, this.op.estendida);
      // posição da etiqueta: direção k×45° a partir do norte, centro da caixa a ~30 px do alvo
      const larg = Math.max(...lin.map(s => c.measureText(s).width)), alt = lin.length * 13;
      const k = this.posEtiqueta.get(tr.a.id) ?? 1, ang = k * Math.PI / 4, dx = Math.sin(ang), dy = -Math.cos(ang);
      const ccx = X + dx * (22 + larg / 2), ccy = Y + dy * (18 + alt / 2);
      const ex = ccx - larg / 2, ey = ccy - alt / 2;
      // linha-guia do alvo até a borda da caixa mais próxima
      const gx = Math.min(Math.max(X, ex - 2), ex + larg + 2), gy = Math.min(Math.max(Y, ey), ey + alt);
      c.beginPath(); c.moveTo(X + dx * 4, Y + dy * 4); c.lineTo(gx, gy); c.lineWidth = 1; c.stroke();
      this.caixasEtiqueta.push({ id: tr.a.id, x: ex - 3, y: ey - 2, w: larg + 6, h: alt + 4 });
      if (emPerda.has(tr.a.id)) lin[0] = `CA ${lin[0]}`;
      // caixa de estado atrás do indicativo (tema com caixas): o estado vem da caixa; o texto, da cor da caixa
      const est: EstadoCaixa | null = emPerda.has(tr.a.id) ? 'alerta' : emPrevisto.has(tr.a.id) ? 'cautela' : this.estadoHandoff(tr);
      const cx = est ? t.caixas?.[est] : undefined;
      lin.forEach((s, i) => {
        if (i === 0 && !cx && est === 'hoEntrada' && !piscaAceso(this.agoraMs())) return;   // tema sem caixas: indicativo pisca
        if (i === 0 && cx) {
          const aceso = !cx.pisca || piscaAceso(this.agoraMs());
          if (aceso) { c.fillStyle = cx.fundo; c.fillRect(ex - 2, ey - 1, c.measureText(s).width + 4, 14); c.fillStyle = cx.texto; }
          c.fillText(s, ex, ey); c.fillStyle = cor; return;
        }
        c.fillText(s, ex, ey + i * 13);
      });
      if (tr.a.id === this.selecionada) { c.strokeStyle = t.selecao; c.lineWidth = 2; c.beginPath(); c.arc(X, Y, 11, 0, Math.PI * 2); c.stroke(); }
    }
    // régua de distância e rumo (verdadeiro)
    if (this.regua) {
      const r = this.regua, d = Math.hypot(r.x1 - r.x0, r.y1 - r.y0), b = norm360(rumoNM(r.x0, r.y0, r.x1, r.y1));
      c.strokeStyle = t.regua; c.fillStyle = t.regua; c.lineWidth = 1.5; c.setLineDash([8, 4]);
      c.beginPath(); c.moveTo(this.sx(r.x0), this.sy(r.y0)); c.lineTo(this.sx(r.x1), this.sy(r.y1)); c.stroke(); c.setLineDash([]);
      c.font = '13px ui-monospace,Menlo,Consolas,monospace';
      c.fillText(`${d.toFixed(1).replace('.', ',')} NM  ${String(Math.round(b) % 360).padStart(3, '0')}°V`, this.sx(r.x1) + 8, this.sy(r.y1) + 6);
    }
    c.textBaseline = 'alphabetic';
  }

  /** Em destaque: aeronaves sob controle do console (pelo handoff, não pela geometria). */
  destaque(tr: Trafego) { return !this.op.console || tr.ho.controle === this.op.console; }

  /** Estado de handoff para a caixa, visto pelo console do operador (core/handoff.ts). */
  estadoHandoff(tr: Trafego): EstadoCaixa | null {
    const op = this.op.console; if (!op) return null;
    const st = this.sim.estadoHandoff(tr.a.id, op);
    return st === 'pendenteEntrada' ? 'hoEntrada' : st === 'pendenteSaida' || st === 'transferido' ? 'hoSaida' : null;
  }

  /** Relógio do piscar (substituível em teste). */
  agoraMs: () => number = () => performance.now();

  /** Régua programática (testes e réplica). */
  definirRegua(x0: number, y0: number, x1: number, y1: number) { this.regua = { x0, y0, x1, y1 }; }
}
