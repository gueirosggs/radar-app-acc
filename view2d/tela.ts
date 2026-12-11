/**
 * Tela 2D estilo STARS em Canvas 2D (prompt principal, REQUISITOS — 2D).
 * Lê só o estado da Simulacao (fonte única com o 3D); não altera o motor, exceto pela seleção.
 *
 * Camadas: fundo (costa, volumes, pistas, anéis) em canvas fora da tela, redesenhado só quando a vista
 * muda; por quadro: rastros, alvos, linhas de projeção, etiquetas, anel de seleção, régua.
 * Interação: roda = zoom no cursor; arrastar = pan; clique (alvo ou etiqueta) = seleciona; segundo clique na etiqueta da selecionada = gira a etiqueta; Shift+arrastar = régua;
 * botão direito = menu de alterações (onMenu); segundo clique na etiqueta da aeronave selecionada = gira a etiqueta (8 posições).
 */
import { type Simulacao, type Trafego, VOLUMES, ESPACO_ATIVO, AERODROMOS, PISTAS_EM_USO, cabeceira, naFinal, frequencia, setoresDoConsole, GEOMETRIA_PMS, PMS_AERODROMO } from '../core/cenario';
import { sentidoPista, type PontoPms } from '../core/pms';
import { PROJ_CRCEA_SE, paraNM } from '../core/projection';
import { linhasEtiqueta } from '../core/etiqueta';
import { rumo as rumoNM, norm360 } from '../core/geo';
import coastRaw from '../data/coast.geojson?raw';
import { type Tema, type EstadoCaixa, piscaAceso } from './temas';
import { type Rotulos, ROTULOS_TODOS } from './rotulos';

export interface OpcoesTela {
  tema: Tema;
  console: string | null;      // APP-SP | APP-RJ | ACC-CW | ACC-BS | null (todas em destaque)
  estendida: boolean;
  projecaoMin: number;         // comprimento da linha de projeção (min de voo)
  aneisNm: number;             // espaçamento dos anéis de distância
  centroAneis: string;         // ICAO do centro dos anéis
  /**
   * Norte magnético no alto da tela: gira a imagem pela declinação (cfg.declinacaoW, 22°W na área), como
   * as proas e os rumos falados (magnéticos). Desligado: norte verdadeiro no alto (como antes).
   */
  norteMagnetico?: boolean;
  /**
   * Órgãos desenhados no mapa (prefixo do nome: APP-SP, ACC-CW…). Padrão `ORGAOS_MAPA`; null = todos.
   * Só a imagem: a posse do espaço (setorDono) continua com todos os volumes.
   */
  orgaosMapa?: string[] | null;
  /** Mapa de um órgão: os demais órgãos ficam esmaecidos e sem rótulo (só o contorno, para os limites). null = geral. */
  orgaoFoco?: string | null;
  /** Supervisor/Chefe de Equipe: aeronaves sob controle de qualquer setor deste órgão ficam em destaque. */
  orgaoDestaque?: string | null;
  /** Submapa: setores em destaque (contorno grosso e preenchimento leve). null = nenhum. */
  setoresFoco?: string[] | null;
  /**
   * Visualização temporária dos setores (pedido do idealizador, 11/12/2026): cor viva e traço próprio por órgão
   * e preenchimento translúcido de cada setor; onde volumes se sobrepõem (lateralmente ou empilhados) o tom
   * escurece. Só imagem: não muda a posse do espaço. Padrão: desligado.
   */
  realceSetores?: boolean;
  /** Rótulos do mapa de fundo que aparecem (view2d/rotulos.ts). Padrão: todos. */
  rotulos?: Rotulos;
}

/** Mapa padrão da área do CRCEA-SE: APP-SP, APP-RJ, ACC-BS e ACC-CW (pedido do idealizador, 09/12/2026). */
export const ORGAOS_MAPA = ['APP-SP', 'APP-RJ', 'ACC-BS', 'ACC-CW'];

/**
 * Estilo do modo `realceSetores`: cores de alto contraste entre si (matizes ≈ 90° apart) e traço por órgão,
 * para o órgão ser identificado mesmo sem cor (APP contínuo; ACC-CW tracejado; ACC-BS traço-ponto).
 * Preenchimento alterna 0,10/0,20 entre setores vizinhos do mesmo órgão. Escolha de projeto (visualização).
 */
export const VISUAL_SETORES: Record<string, { cor: string; traco: number[] }> = {
  'APP-SP': { cor: '#2ecc71', traco: [] }, 'APP-RJ': { cor: '#1fb5f0', traco: [] },
  'ACC-CW': { cor: '#e056e0', traco: [12, 6] }, 'ACC-BS': { cor: '#f5a623', traco: [14, 4, 2, 4] },
};
export const ALFA_REALCE = [0.10, 0.20];

export const COSTA = (JSON.parse(coastRaw).features[0].geometry.coordinates as number[][]).map(([lon, lat]) => paraNM(PROJ_CRCEA_SE, lat, lon));

/**
 * Centro (centroide de área) da parte de um polígono de tela dentro do retângulo [x0,x1]×[y0,y1]
 * (recorte de Sutherland–Hodgman). Nulo se nada do polígono estiver visível.
 */
export function centroVisivel(ax: number[], ay: number[], x0: number, y0: number, x1: number, y1: number): { x: number; y: number } | null {
  let pts = ax.map((x, i) => [x, ay[i]] as [number, number]);
  const lados: [(p: [number, number]) => boolean, (a: [number, number], b: [number, number]) => [number, number]][] = [
    [p => p[0] >= x0, (a, b) => [x0, a[1] + (b[1] - a[1]) * (x0 - a[0]) / (b[0] - a[0])]],
    [p => p[0] <= x1, (a, b) => [x1, a[1] + (b[1] - a[1]) * (x1 - a[0]) / (b[0] - a[0])]],
    [p => p[1] >= y0, (a, b) => [a[0] + (b[0] - a[0]) * (y0 - a[1]) / (b[1] - a[1]), y0]],
    [p => p[1] <= y1, (a, b) => [a[0] + (b[0] - a[0]) * (y1 - a[1]) / (b[1] - a[1]), y1]],
  ];
  for (const [dentro, corte] of lados) {
    const ent = pts; pts = [];
    for (let i = 0; i < ent.length; i++) {
      const a = ent[i], b = ent[(i + 1) % ent.length];
      if (dentro(b)) { if (!dentro(a)) pts.push(corte(a, b)); pts.push(b); } else if (dentro(a)) pts.push(corte(a, b));
    }
    if (!pts.length) return null;
  }
  let A = 0, cx = 0, cy = 0;
  for (let i = 0; i < pts.length; i++) {
    const [xa, ya] = pts[i], [xb, yb] = pts[(i + 1) % pts.length], k = xa * yb - xb * ya;
    A += k; cx += (xa + xb) * k; cy += (ya + yb) * k;
  }
  if (Math.abs(A) < 1e-6) return null;
  return { x: cx / (3 * A), y: cy / (3 * A) };
}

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
   * (passos de 45°). Segundo clique na etiqueta (aeronave já selecionada) gira para a próxima, para tirar sobreposição.
   */
  readonly posEtiqueta = new Map<string, number>();
  /** Retângulos das etiquetas do último quadro (px), para clique, giro e menu. */
  private caixasEtiqueta: { id: string; x: number; y: number; w: number; h: number }[] = [];

  constructor(cv: HTMLCanvasElement, public sim: Simulacao, public op: OpcoesTela) {
    this.cv = cv; this.ctx = cv.getContext('2d')!;
    new ResizeObserver(() => this.redimensionar()).observe(cv);
    this.redimensionar(); this.eventos();
  }

  invalidarFundo() { this.fundoSujo = true; }

  // ---------- coordenadas ----------
  // mundo (NM, x leste, y norte verdadeiro) → tela: gira pela declinação (θ > 0 = imagem no sentido horário,
  // de modo que o norte magnético — 22° a oeste do verdadeiro — fique no alto) e escala em torno do centro.
  /** Rotação da imagem (graus, horário): declinação W com norte magnético no alto; 0 com norte verdadeiro. */
  get rotacaoGraus() { return this.op.norteMagnetico ? this.sim.cfg.declinacaoW : 0; }
  private get cs() { const r = this.rotacaoGraus * Math.PI / 180; return [Math.cos(r), Math.sin(r)] as const; }
  sx = (x: number, y: number) => { const [c, s] = this.cs; return this.W / 2 + ((x - this.cx) * c + (y - this.cy) * s) * this.esc; };
  sy = (x: number, y: number) => { const [c, s] = this.cs; return this.H / 2 - (-(x - this.cx) * s + (y - this.cy) * c) * this.esc; };
  /** Deslocamento de tela (px) → deslocamento no mundo (NM), com a rotação desfeita. */
  private desloc(dpx: number, dpy: number) { const [c, s] = this.cs, u = dpx / this.esc, v = -dpy / this.esc; return { dx: u * c - v * s, dy: u * s + v * c }; }
  mx = (px: number, py: number) => this.cx + this.desloc(px - this.W / 2, py - this.H / 2).dx;
  my = (px: number, py: number) => this.cy + this.desloc(px - this.W / 2, py - this.H / 2).dy;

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
    cv.addEventListener('wheel', e => {
      e.preventDefault();
      const { px, py } = pos(e), x = this.mx(px, py), y = this.my(px, py);
      this.esc = Math.min(40, Math.max(0.6, this.esc * Math.exp(-e.deltaY * 0.0015)));
      const d = this.desloc(px - this.W / 2, py - this.H / 2); this.cx = x - d.dx; this.cy = y - d.dy;   // ponto sob o cursor fica parado
      this.fundoSujo = true;
    }, { passive: false });
    cv.addEventListener('pointerdown', e => {
      const { px, py } = pos(e); cv.setPointerCapture(e.pointerId);
      if (e.button === 2) return;   // botão direito: menu (contextmenu); régua só com Shift + arrastar
      const regua = e.shiftKey;
      arr = { px, py, cx: this.cx, cy: this.cy, moveu: false, regua };
      if (regua) this.regua = { x0: this.mx(px, py), y0: this.my(px, py), x1: this.mx(px, py), y1: this.my(px, py) };
    });
    cv.addEventListener('pointermove', e => {
      if (!arr) return;
      const { px, py } = pos(e);
      if (Math.hypot(px - arr.px, py - arr.py) > 4) arr.moveu = true;
      if (arr.regua && this.regua) { this.regua.x1 = this.mx(px, py); this.regua.y1 = this.my(px, py); return; }
      if (arr.moveu) { const d = this.desloc(px - arr.px, py - arr.py); this.cx = arr.cx - d.dx; this.cy = arr.cy - d.dy; this.fundoSujo = true; }
    });
    cv.addEventListener('pointerup', e => {
      if (!arr) return;
      const { px, py } = pos(e);
      if (!arr.moveu && !arr.regua) {
        // segundo clique na etiqueta da aeronave já selecionada: gira a etiqueta (8 posições); senão, seleciona
        const et = this.etiquetaEm(px, py);
        if (et && et === this.selecionada) this.girarEtiqueta(et);
        else this.selecionar(et ?? this.maisProxima(px, py));
      }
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
  /**
   * Áreas ocupadas pelo tráfego no último quadro, em px de janela (clientX/Y): etiquetas e alvos (±12 px).
   * Usado para abrir janelas (menu) fora da zona de conflito.
   */
  ocupado(): { x: number; y: number; w: number; h: number }[] {
    const r = this.cv.getBoundingClientRect(), o = this.caixasEtiqueta.map(b => ({ x: b.x + r.left, y: b.y + r.top, w: b.w, h: b.h }));
    for (const tr of this.sim.trafegos) {
      const p = this.sim.plotes.get(tr.a.id)?.at(-1); if (!p) continue;
      o.push({ x: this.sx(p.x, p.y) + r.left - 12, y: this.sy(p.x, p.y) + r.top - 12, w: 24, h: 24 });
    }
    return o;
  }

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
      const d = Math.hypot(this.sx(p.x, p.y) - px, this.sy(p.x, p.y) - py);
      if (d < dm) { dm = d; melhor = tr.a.id; }
    }
    return melhor;
  }

  /**
   * Enquadra na tela (já na rotação da imagem, norte magnético) com 4% de margem e o zoom limitado a 0,6–40 px/NM:
   * - sem argumento: visão geral, todos os setores dos órgãos do mapa (`orgaosMapa`, padrão os 4 órgãos);
   * - com setores ("APP-SP 07") ou órgãos ("APP-SP"): só esses (mapa do órgão ou submapa do setor).
   * Volumes "(complemento)" não entram (mesmo contorno do setor).
   */
  enquadrar(alvos?: string[]) {
    const vis = this.op.orgaosMapa === undefined ? ORGAOS_MAPA : this.op.orgaosMapa, [c, s] = this.cs;
    const quer = (o: string) => alvos?.length ? alvos.includes(o) || alvos.includes(o.split(' ')[0]) : !vis || vis.includes(o.split(' ')[0]);
    const pts = VOLUMES.filter(v => !v.props.nome.includes('(complemento)') && quer(v.props.orgao)).flatMap(v => v.aneis.flat());
    if (!pts.length) return;
    const u = pts.map(p => p.x * c + p.y * s), w = pts.map(p => -p.x * s + p.y * c);   // eixos da tela (antes da escala)
    const [u0, u1, w0, w1] = [Math.min(...u), Math.max(...u), Math.min(...w), Math.max(...w)];
    this.esc = Math.min(40, Math.max(0.6, 0.96 * Math.min(this.W / (u1 - u0 || 1), this.H / (w1 - w0 || 1))));
    const um = (u0 + u1) / 2, wm = (w0 + w1) / 2;
    this.cx = um * c - wm * s; this.cy = um * s + wm * c; this.fundoSujo = true;
  }
  centrarEm(icao: string) { const a = AERODROMOS.find(x => x.icao === icao); if (!a) return; const p = paraNM(PROJ_CRCEA_SE, a.arp.lat, a.arp.lon); this.cx = p.x; this.cy = p.y; this.fundoSujo = true; }

  // ---------- fundo ----------
  private desenharFundo() {
    const c = this.fundo.getContext('2d')!, t = this.op.tema;
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    c.fillStyle = t.fundo; c.fillRect(0, 0, this.W, this.H);
    const rot = this.op.rotulos ?? ROTULOS_TODOS;
    // anéis de distância
    const ca = AERODROMOS.find(a => a.icao === this.op.centroAneis);
    if (ca && this.op.aneisNm > 0) {
      const p = paraNM(PROJ_CRCEA_SE, ca.arp.lat, ca.arp.lon);
      c.strokeStyle = t.aneis; c.lineWidth = 1; c.fillStyle = t.mapa; c.font = '11px ui-monospace,Menlo,Consolas,monospace';
      for (let r = this.op.aneisNm; r <= 300; r += this.op.aneisNm) {
        c.beginPath(); c.arc(this.sx(p.x, p.y), this.sy(p.x, p.y), r * this.esc, 0, Math.PI * 2); c.stroke();
        if (rot.aneis && r * this.esc > 30) c.fillText(String(r), this.sx(p.x, p.y) + 3, this.sy(p.x, p.y) - r * this.esc - 3);
      }
    }
    // costa
    c.strokeStyle = t.costa; c.lineWidth = 1.2; c.beginPath();
    COSTA.forEach((p, i) => (i ? c.lineTo(this.sx(p.x, p.y), this.sy(p.x, p.y)) : c.moveTo(this.sx(p.x, p.y), this.sy(p.x, p.y)))); c.stroke();
    // volumes (tracejados: ilustrativos)
    c.lineWidth = 1.4;
    // cor do órgão; setores (ex.: "APP-SP S1", variante TMA-SP 2000) herdam a cor do órgão ("APP-SP")
    const realce = !!this.op.realceSetores;
    const cor = (o: string) => (realce ? VISUAL_SETORES[o.split(' ')[0]]?.cor : undefined) ?? t.volume[o] ?? t.volume[o.split(' ')[0]] ?? t.mapa;
    const nPorOrgao: Record<string, number> = {};
    const rotulos: { x: number; y: number }[] = [];
    const acc: { v: (typeof VOLUMES)[number]; ax: number[]; ay: number[] }[] = [];
    const vis = this.op.orgaosMapa === undefined ? ORGAOS_MAPA : this.op.orgaosMapa;
    for (const v of VOLUMES) {
      if (vis && !vis.includes(v.props.orgao.split(' ')[0])) continue;   // fora da área (ex.: ACC-RE, ACC-AO)
      // complementos do envelope da TMA (setor até FL245): mesmo contorno do setor, só poluiriam a tela
      if (v.props.nome.includes('(complemento)')) continue;
      // mapa de um órgão: os outros só como contorno esmaecido (limites e vizinhos), sem rótulo
      const fora = !!this.op.orgaoFoco && v.props.orgao.split(' ')[0] !== this.op.orgaoFoco;
      const foco = !!this.op.setoresFoco?.includes(v.props.orgao);
      c.globalAlpha = fora ? 0.3 : 1; c.lineWidth = foco ? 3.2 : 1.4;
      c.strokeStyle = cor(v.props.orgao); c.setLineDash(v.props.ilustrativo ? [6, 5] : []);
      if (realce) {   // visualização: traço do órgão, linha mais grossa e preenchimento translúcido
        const org = v.props.orgao.split(' ')[0], k = nPorOrgao[org] = (nPorOrgao[org] ?? -1) + 1;
        c.setLineDash(VISUAL_SETORES[org]?.traco ?? []); c.lineWidth = foco ? 3.6 : 2;
        for (const anel of v.aneis) {
          c.beginPath(); anel.forEach((p, i) => (i ? c.lineTo(this.sx(p.x, p.y), this.sy(p.x, p.y)) : c.moveTo(this.sx(p.x, p.y), this.sy(p.x, p.y))));
          c.closePath(); c.fillStyle = cor(v.props.orgao); c.globalAlpha = (fora ? 0.3 : 1) * ALFA_REALCE[k % 2]; c.fill();
        }
        c.globalAlpha = fora ? 0.3 : 1;
      }
      if (foco) for (const anel of v.aneis) {   // submapa: preenchimento leve do setor em destaque
        c.beginPath(); anel.forEach((p, i) => (i ? c.lineTo(this.sx(p.x, p.y), this.sy(p.x, p.y)) : c.moveTo(this.sx(p.x, p.y), this.sy(p.x, p.y))));
        c.closePath(); c.fillStyle = cor(v.props.orgao); c.globalAlpha = 0.12; c.fill(); c.globalAlpha = 1;
      }
      for (const anel of v.aneis) { c.beginPath(); anel.forEach((p, i) => (i ? c.lineTo(this.sx(p.x, p.y), this.sy(p.x, p.y)) : c.moveTo(this.sx(p.x, p.y), this.sy(p.x, p.y)))); c.closePath(); c.stroke(); }
      c.globalAlpha = 1; c.lineWidth = 1.4;
      if (fora || !rot.setores) continue;
      const a = v.aneis[0], ax = a.map(p => this.sx(p.x, p.y)), ay = a.map(p => this.sy(p.x, p.y));
      if (v.props.orgao.startsWith('APP') || v.props.delegavel) {
        c.fillStyle = cor(v.props.orgao); c.font = '12px system-ui,sans-serif';
        // volumes empilhados (mesmo contorno, faixas de altitude diferentes): rótulos um abaixo do outro
        const lx = ax.reduce((s, x) => s + x, 0) / ax.length - 40; let ly = Math.min(...ay) + 16;
        while (rotulos.some(r => Math.abs(r.x - lx) < 120 && Math.abs(r.y - ly) < 14)) ly += 14;
        rotulos.push({ x: lx, y: ly });
        c.fillText(rot.niveis ? `${v.props.nome} ${Math.round(v.props.piso_ft / 100).toString().padStart(3, '0')}–${Math.round(v.props.teto_ft / 100)}` : v.props.nome, lx, ly);
      } else if (v.props.orgao.startsWith('ACC')) acc.push({ v, ax, ay });
    }
    // setores de ACC: rótulo no centro da parte VISÍVEL do setor (os setores são maiores que a tela), com faixa de
    // níveis e frequência fictícia; setores empilhados (baixo/alto, mesmo contorno) ficam um abaixo do outro
    c.font = '12px system-ui,sans-serif'; c.textAlign = 'center';
    for (const { v, ax, ay } of acc) {
      const ctr = centroVisivel(ax, ay, 30, 30, this.W - 30, this.H - 40); if (!ctr) continue;
      const fl = (ft: number) => Math.round(ft / 100).toString().padStart(3, '0');
      const f = frequencia(v.props.orgao);
      const linhas = rot.niveis ? [v.props.nome, `FL${fl(v.props.piso_ft)}–${fl(v.props.teto_ft)}${f ? ' · ' + f : ''}`] : [v.props.nome];
      let y = ctr.y - 7;
      while (rotulos.some(r => Math.abs(r.x - (ctr.x - 40)) < 120 && Math.abs(r.y - y) < 28)) y += 30;
      rotulos.push({ x: ctr.x - 40, y });
      c.fillStyle = cor(v.props.orgao);
      linhas.forEach((l, i) => c.fillText(l, ctr.x, y + i * 14));
    }
    c.textAlign = 'start';
    c.setLineDash([]);
    if (realce) {   // legenda do modo de visualização (canto inferior esquerdo)
      const orgs = Object.keys(VISUAL_SETORES).filter(o => !vis || vis.includes(o));
      const x0 = 12, h = 18, y0 = this.H - 24 - h * (orgs.length + 1);
      c.globalAlpha = 0.85; c.fillStyle = t.fundo; c.fillRect(x0 - 6, y0 - 16, 300, h * (orgs.length + 1) + 10); c.globalAlpha = 1;
      c.font = '12px system-ui,sans-serif';
      orgs.forEach((o, i) => {
        const y = y0 + i * h; c.strokeStyle = c.fillStyle = VISUAL_SETORES[o].cor; c.lineWidth = 2.5; c.setLineDash(VISUAL_SETORES[o].traco);
        c.beginPath(); c.moveTo(x0, y - 4); c.lineTo(x0 + 40, y - 4); c.stroke(); c.setLineDash([]); c.fillText(o, x0 + 48, y);
      });
      c.fillStyle = t.rotulo; c.fillText('mais escuro = volumes sobrepostos', x0, y0 + orgs.length * h);
    }
    // pistas e eixo estendido das pistas em uso (marcas a cada 5 NM até 15 NM)
    c.font = '11px system-ui,sans-serif';
    for (const a of AERODROMOS) {
      if (a.icao === 'SBBR') continue;   // referência ATM 015, fora da área
      const cab = a.cabeceiras;
      c.strokeStyle = t.mapa; c.lineWidth = 2;
      for (let i = 0; i + 1 < cab.length; i += 2) {
        const p = paraNM(PROJ_CRCEA_SE, cab[i].lat, cab[i].lon), q = paraNM(PROJ_CRCEA_SE, cab[i + 1].lat, cab[i + 1].lon);
        c.beginPath(); c.moveTo(this.sx(p.x, p.y), this.sy(p.x, p.y)); c.lineTo(this.sx(q.x, q.y), this.sy(q.x, q.y)); c.stroke();
      }
      const arp = paraNM(PROJ_CRCEA_SE, a.arp.lat, a.arp.lon);
      c.fillStyle = t.mapa; if (rot.aerodromos) c.fillText(a.icao, this.sx(arp.x, arp.y) + 6, this.sy(arp.x, arp.y) + 14);
      const rwy = PISTAS_EM_USO[a.icao];
      if (rwy) {
        const th = cabeceira(a.icao, rwy), f = naFinal(th, 15);
        c.lineWidth = 1; c.setLineDash([2, 4]);
        c.beginPath(); c.moveTo(this.sx(th.x, th.y), this.sy(th.x, th.y)); c.lineTo(this.sx(f.x, f.y), this.sy(f.x, f.y)); c.stroke(); c.setLineDash([]);
        for (const d of [5, 10, 15]) { const m = naFinal(th, d); c.fillRect(this.sx(m.x, m.y) - 1.5, this.sy(m.x, m.y) - 1.5, 3, 3); }
      }
    }
    // Point Merge de SBGR (core/pms.ts): transições de entrada, pernas publicadas do fim dos arcos ao merge point
    // e trecho até o IAF da pista em uso em traço contínuo de 1 px; arcos de sequenciamento tracejados de 2 px.
    // Nomes sempre: merge point, pontas dos arcos, início das entradas e IAF; os demais seguem os rótulos de aeródromos.
    if (this.sim.cfg.pms) {
      const g = GEOMETRIA_PMS, cor = t.procedimento ?? t.esmaecido, apos = g.aposMerge[sentidoPista(PISTAS_EM_USO[PMS_AERODROMO])];
      const linha = (v: { x: number; y: number }[]) => {
        c.beginPath(); v.forEach((p, k) => (k ? c.lineTo(this.sx(p.x, p.y), this.sy(p.x, p.y)) : c.moveTo(this.sx(p.x, p.y), this.sy(p.x, p.y)))); c.stroke();
      };
      const pontos = (v: PontoPms[], sempre: (k: number) => boolean) => v.forEach((p, k) => {
        const x = this.sx(p.x, p.y), y = this.sy(p.x, p.y);
        c.fillRect(x - 2, y - 2, 4, 4);
        if (sempre(k) || rot.aerodromos) c.fillText(p.nome, x + 5, y - 4);
      });
      c.save(); c.strokeStyle = cor; c.fillStyle = cor; c.font = '11px system-ui,sans-serif'; c.lineWidth = 1;
      linha([...g.entradaA, g.pernaA[0]]); linha([...g.entradaB, g.pernaB[0]]);
      linha([g.pernaA[g.pernaA.length - 1], g.merge]); linha([g.pernaB[g.pernaB.length - 1], g.merge]); linha([g.merge, ...apos]);
      pontos(g.entradaA, k => k === 0); pontos(g.entradaB, k => k === 0); pontos(apos, k => k === apos.length - 1);
      c.lineWidth = 2; c.setLineDash([8, 4]);
      for (const perna of [g.pernaA, g.pernaB]) { linha(perna); pontos(perna, k => k === 0 || k === perna.length - 1); }
      c.setLineDash([]);
      const mx = this.sx(g.merge.x, g.merge.y), my = this.sy(g.merge.x, g.merge.y);
      c.beginPath(); c.moveTo(mx, my - 8); c.lineTo(mx + 7, my + 5); c.lineTo(mx - 7, my + 5); c.closePath(); c.stroke();
      c.font = 'bold 12px system-ui,sans-serif'; c.fillText(g.merge.nome, mx + 9, my + 4);
      c.restore();
    }
    // indicador de norte (canto superior direito): V = verdadeiro, M = magnético
    this.desenharNorte(c);
    // aviso permanente (prompt principal: polígonos ilustrativos marcados na interface)
    c.fillStyle = t.esmaecido; c.font = '12px system-ui,sans-serif';   // legível (≥ 3:1), não cor de mapa
    // aviso honesto conforme a setorização: AIP vigente (setores publicados) ou desenho ilustrativo
    const trf = this.sim.cfg.roteiro?.fo === 'GRADE' ? 'TRÁFEGO DA GRADE SIROS/ANAC, ROTAS ILUSTRATIVAS' : 'TRÁFEGO FICTÍCIO';
    c.fillText(ESPACO_ATIVO.id === 'aip-vigente' ? `SETORES AIP ENR 2.1 (A 23-2026, CONFERIR VIGENTE) · COSTA ILUSTRATIVA · ${trf} · NÃO USAR PARA OPERAÇÃO`
      : `ESPAÇO AÉREO E COSTA ILUSTRATIVOS · ${trf} · NÃO USAR PARA OPERAÇÃO`, 12, this.H - 12);
    this.fundoSujo = false;
  }

  private desenharNorte(c: CanvasRenderingContext2D) {
    const ox = this.W - 44, oy = 62, L = 34, t = this.op.tema;
    c.save(); c.strokeStyle = t.esmaecido; c.fillStyle = t.esmaecido; c.lineWidth = 1.5; c.font = '11px system-ui,sans-serif'; c.textAlign = 'center';
    for (const [nome, grau] of [['V', this.rotacaoGraus], ['M', this.rotacaoGraus - this.sim.cfg.declinacaoW]] as const) {
      const r = grau * Math.PI / 180, x = ox + L * Math.sin(r), y = oy - L * Math.cos(r);
      c.beginPath(); c.moveTo(ox, oy); c.lineTo(x, y); c.stroke();
      c.fillText(nome, ox + (L + 9) * Math.sin(r), oy - (L + 9) * Math.cos(r) + 4);
    }
    c.restore();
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
      const p = h[h.length - 1], X = this.sx(p.x, p.y), Y = this.sy(p.x, p.y);
      if (X < -80 || Y < -60 || X > this.W + 80 || Y > this.H + 60) continue;
      const dest = this.destaque(tr);
      const cor = emPerda.has(tr.a.id) ? t.alerta : emPrevisto.has(tr.a.id) ? t.previsto : dest ? t.rotulo : t.esmaecido;
      c.fillStyle = cor; c.strokeStyle = cor;
      // rastro: 5 plotes anteriores, cada vez menores
      for (let k = 0; k < h.length - 1; k++) { const r = 1 + k * 0.35; c.globalAlpha = 0.35 + 0.1 * k; c.fillRect(this.sx(h[k].x, h[k].y) - r, this.sy(h[k].x, h[k].y) - r, 2 * r, 2 * r); }
      c.globalAlpha = 1;
      // alvo
      c.lineWidth = dest ? 1.6 : 1;
      c.beginPath(); c.arc(X, Y, dest ? 4 : 3, 0, Math.PI * 2); dest ? c.fill() : c.stroke();
      // linha de projeção: GS × tempo, na proa
      const L = p.gsKt / 60 * this.op.projecaoMin * this.esc, rp = (p.proa + this.rotacaoGraus) * Math.PI / 180;   // proa verdadeira + rotação da imagem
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
    // régua de distância e rumo (verdadeiro e magnético)
    if (this.regua) {
      const r = this.regua, d = Math.hypot(r.x1 - r.x0, r.y1 - r.y0), b = norm360(rumoNM(r.x0, r.y0, r.x1, r.y1));
      c.strokeStyle = t.regua; c.fillStyle = t.regua; c.lineWidth = 1.5; c.setLineDash([8, 4]);
      c.beginPath(); c.moveTo(this.sx(r.x0, r.y0), this.sy(r.x0, r.y0)); c.lineTo(this.sx(r.x1, r.y1), this.sy(r.x1, r.y1)); c.stroke(); c.setLineDash([]);
      c.font = '13px ui-monospace,Menlo,Consolas,monospace';
      c.fillText(`${d.toFixed(1).replace('.', ',')} NM  ${String(Math.round(b) % 360).padStart(3, '0')}°V ${String(Math.round(this.sim.magnetico(b)) % 360).padStart(3, '0')}°M`, this.sx(r.x1, r.y1) + 8, this.sy(r.x1, r.y1) + 6);
    }
    c.textBaseline = 'alphabetic';
  }

  /** Em destaque: aeronaves sob controle do console (pelo handoff, não pela geometria). */
  destaque(tr: Trafego) {
    if (!this.op.console && this.op.orgaoDestaque) return tr.ho.controle.split(' ')[0] === this.op.orgaoDestaque;
    return !this.op.console || setoresDoConsole(this.op.console).includes(tr.ho.controle);
  }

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
