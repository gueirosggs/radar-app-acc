/**
 * Desenho do exercício ao lado da ficha (ficha.html): mapa dos setores da AIP vigente (ENR 2.1) com o console
 * avaliado em destaque, aeródromos e costa, mais o resumo do exercício do catálogo.
 * Só leitura de dados públicos do projeto (data/variantes/aip_vigente.geojson, data/airports.json,
 * data/coast.geojson). Projeção equirretangular com cos(lat) no centro: escala correta o bastante para
 * a área de um órgão (erro < 1% em 5° de latitude). Norte verdadeiro no alto.
 */
import aip from '../data/variantes/aip_vigente.geojson?raw';
import costa from '../data/coast.geojson?raw';
import aeroportos from '../data/airports.json';
import type { TipoExercicio } from '../training/catalogo';

type Anel = [number, number][];
/** `orgao`: prefixo do nome (APP-SP, ACC-CW...); `posicao`: console dono do volume (a fração TMA-RJ 03F é do APP-RJ 03). */
interface Setor { nome: string; orgao: string; posicao: string; aneis: Anel[]; piso: number; teto: number }
interface Geo { features: { properties: Record<string, unknown>; geometry: { type: string; coordinates: unknown } }[] }

const aneisDe = (g: { type: string; coordinates: unknown }): Anel[] =>
  g.type === 'Polygon' ? [(g.coordinates as Anel[])[0]] : g.type === 'MultiPolygon' ? (g.coordinates as Anel[][]).map(p => p[0])
    : g.type === 'LineString' ? [g.coordinates as Anel] : g.type === 'MultiLineString' ? g.coordinates as Anel[] : [];

/** Setores da AIP vigente sem os volumes de complemento do envelope (desenho limpo, um polígono por setor). */
export const SETORES: Setor[] = (JSON.parse(aip) as Geo).features
  .filter(f => !String(f.properties.nome).includes('complemento'))
  .map(f => ({ nome: String(f.properties.nome), orgao: String(f.properties.nome).split(' ')[0],
    posicao: String(f.properties.orgao ?? f.properties.nome), aneis: aneisDe(f.geometry),
    piso: Number(f.properties.piso_ft), teto: Number(f.properties.teto_ft) }));
const COSTA: Anel[] = (JSON.parse(costa) as Geo).features.flatMap(f => aneisDe(f.geometry));
const AD = (aeroportos as { aerodromos: { icao: string; arp: { lat: number; lon: number } }[] }).aerodromos;

/** Órgãos (prefixo do nome do setor) na ordem da área do simulador. */
export const ORGAOS = ['APP-SP', 'APP-RJ', 'ACC-CW', 'ACC-BS', 'ACC-RE', 'ACC-AO'].filter(o => SETORES.some(s => s.orgao === o));

/**
 * Setores destacados pelo texto do console da ficha: "APP-SP" (órgão inteiro), "APP-SP 07" (um setor) ou
 * vários juntos com " + " (mesmo formato de `juntarConsole`). Nomes da setorização ilustrativa (ex.: "APP-SP S3")
 * caem no órgão inteiro.
 */
export function setoresDoConsole(console: string): Setor[] {
  const partes = console.split('+').map(p => p.trim()).filter(Boolean);
  const sel = new Set<Setor>();
  for (const p of partes) {
    const exato = SETORES.filter(s => s.posicao === p || s.nome === p);
    (exato.length ? exato : SETORES.filter(s => s.orgao === p.split(' ')[0])).forEach(s => sel.add(s));
  }
  return [...sel];
}

const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
const fl = (ft: number) => ft <= 0 ? 'GND' : ft >= 60000 ? 'UNL' : ft >= 10000 && ft % 100 === 0 ? `FL${String(ft / 100).padStart(3, '0')}` : `${ft} ft`;

/** Desenha o mapa no canvas (tamanho do elemento × devicePixelRatio). */
export function desenharMapa(cv: HTMLCanvasElement, console: string) {
  const dpr = window.devicePixelRatio || 1, W = cv.clientWidth || 360, H = cv.clientHeight || 360;
  cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
  const g = cv.getContext('2d')!; g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.fillStyle = '#fbfaf6'; g.fillRect(0, 0, W, H);
  const dest = setoresDoConsole(console);
  const org = new Set(dest.map(s => s.orgao));
  const foco = dest.length ? SETORES.filter(s => org.has(s.orgao)) : SETORES.filter(s => s.orgao.startsWith('APP'));
  let [x0, x1, y0, y1] = [180, -180, 90, -90];
  for (const s of foco) for (const a of s.aneis) for (const [lon, lat] of a) { x0 = Math.min(x0, lon); x1 = Math.max(x1, lon); y0 = Math.min(y0, lat); y1 = Math.max(y1, lat); }
  const k = Math.cos(((y0 + y1) / 2) * Math.PI / 180), m = 14;
  const esc_ = Math.min((W - 2 * m) / ((x1 - x0) * k || 1), (H - 2 * m) / ((y1 - y0) || 1));
  const ox = (W - (x1 - x0) * k * esc_) / 2, oy = (H - (y1 - y0) * esc_) / 2;
  const P = (lon: number, lat: number): [number, number] => [ox + (lon - x0) * k * esc_, oy + (y1 - lat) * esc_];
  const caminho = (a: Anel, fechar = true) => { g.beginPath(); a.forEach(([lo, la], i) => { const [x, y] = P(lo, la); i ? g.lineTo(x, y) : g.moveTo(x, y); }); if (fechar) g.closePath(); };
  // costa
  g.strokeStyle = '#9fb3c8'; g.lineWidth = 1.5; for (const a of COSTA) { caminho(a, false); g.stroke(); }
  // setores: demais (fio), do órgão (cinza), destacados (âmbar)
  for (const s of SETORES) {
    const d = dest.includes(s), o = org.has(s.orgao);
    for (const a of s.aneis) {
      caminho(a);
      if (d) { g.fillStyle = 'rgba(180,95,6,.18)'; g.fill(); }
      g.strokeStyle = d ? '#b45f06' : o ? '#5b6470' : '#d8d2c4'; g.lineWidth = d ? 2 : 1; g.setLineDash(d || o ? [] : [3, 3]); g.stroke();
    }
  }
  g.setLineDash([]);
  // rótulos dos setores destacados (número + limites) no centro da caixa
  g.font = '600 11px system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  for (const s of dest) {
    const pts = s.aneis[0]; if (!pts?.length) continue;
    // centro da caixa envolvente (a média dos vértices puxa para os trechos com muitos pontos)
    const lo = pts.map(p => p[0]), la = pts.map(p => p[1]);
    const [x, y] = P((Math.min(...lo) + Math.max(...lo)) / 2, (Math.min(...la) + Math.max(...la)) / 2);
    const txt = (t: string, yy: number) => { g.lineWidth = 3; g.strokeStyle = '#fbfaf6'; g.strokeText(t, x, yy); g.fillStyle = '#7a3f00'; g.fillText(t, x, yy); };
    txt(s.nome.split(' ').slice(1).join(' ') || s.nome, y - 6);
    g.font = '10px system-ui,sans-serif'; txt(`${fl(s.piso)}–${fl(s.teto)}`, y + 7); g.font = '600 11px system-ui,sans-serif';
  }
  // aeródromos
  g.textAlign = 'left';
  for (const a of AD) {
    const [x, y] = P(a.arp.lon, a.arp.lat); if (x < 0 || y < 0 || x > W || y > H) continue;
    g.fillStyle = '#1d232a'; g.beginPath(); g.arc(x, y, 3, 0, 7); g.fill(); g.font = '10px system-ui,sans-serif'; g.fillText(a.icao, x + 5, y - 5);
  }
  // escala (NM) e norte
  const nmPx = esc_ / 60, alvo = [10, 20, 50, 100, 200].find(n => n * nmPx > 60) ?? 200;
  g.strokeStyle = '#1d232a'; g.lineWidth = 2; g.beginPath(); g.moveTo(m, H - m); g.lineTo(m + alvo * nmPx, H - m); g.stroke();
  g.fillStyle = '#1d232a'; g.font = '10px system-ui,sans-serif'; g.fillText(`${alvo} NM`, m, H - m - 6);
  g.textAlign = 'right'; g.fillText('N ↑ (verdadeiro)', W - m, m + 4);
}

/** HTML do painel: título, mapa e resumo do exercício do catálogo. */
export function htmlDesenho(ex: TipoExercicio | undefined, console: string): string {
  const n = setoresDoConsole(console).length;
  return `<h2>Desenho do exercício</h2>
    <canvas id="mapaEx" role="img" aria-label="Mapa dos setores do console avaliado"></canvas>
    <p class="fonte">${console ? `Console <b>${esc(console)}</b> em âmbar (${n} setor${n === 1 ? '' : 'es'}); traço cinza: demais setores do órgão.` : 'Escolha o console para destacar os setores.'}
      Setores: AIP ENR 2.1, AIRAC A 23-2026 (conferir edição vigente); costa ilustrativa.</p>
    ${ex ? `<h3>${esc(ex.id)} · ${esc(ex.nome)}</h3><p>${esc(ex.descricao)}</p>
      <p class="fonte"><b>Progressão:</b> ${esc(ex.progressao)}<br><b>Métricas:</b> ${esc(ex.metricas.join(' · '))}</p>`
      : '<p class="fonte">Escolha o exercício do catálogo para ver a descrição.</p>'}`;
}
