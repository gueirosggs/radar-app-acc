/**
 * Cenário e simulação da Fase 1: tráfego FICTÍCIO sobre o motor único (sim, airspace, alerts, events).
 * Sem desenho: o 2D (view2d) e o 3D (view3d) leem o mesmo estado — fonte única.
 *
 * Fluxos (prompt principal, DADOS – Fase 1):
 *  - chegadas ILS em SBSP 17R, SBGR, SBKP, SBRJ, SBGL (cabeceira em uso configurável em PISTAS_EM_USO);
 *  - partidas por SID ILUSTRATIVA dos mesmos 5 aeródromos (subida no eixo, fixo D a 8 NM, portão de saída
 *    a 45 NM e continuação para o nível de cruzeiro), cruzando o fluxo de chegada (FO-14);
 *  - ponte aérea SBSP↔SBRJ pelo corredor (ACC-CW, delegável conforme a fase de data/delegacao.json);
 *  - sobrevoos do ACC em FL330–FL390.
 * Indicativos fictícios. Rotas e perfis são ilustrativos (não são procedimentos publicados).
 *
 * Desempenho (passo 2 do estudo): velocidades por CAS/Mach e razões verticais do perfil do tipo
 * (core/desempenho.ts, OpenAP por padrão), convertidas para TAS na atmosfera ISA e para GS com o vento
 * do cenário (core/atmosfera.ts). Razão de curva pela TAS (inclinação 25°, máx. 3°/s).
 *
 * Plano de voo e instruções (passo 4): fixos com nomes SINTÉTICOS (com dígitos, para não confundir com
 * nomes reais da AIP), código SSR fictício, CFL/XFL, direto a fixo, espera, troca de pista, Mach.
 * Nível instruído não tira a aeronave da rota; só a proa (vetoração) tira.
 *
 * Varredura radar: o estado avança em passos de 1 s (mesmo passo do teste A5); a tela só recebe um
 * "plote" a cada período de varredura (padrão 4,5 s, configurável 4–5 s conforme o prompt principal).
 */
import airportsJson from '../data/airports.json';
import delegacaoJson from '../data/delegacao.json';
import distribuicaoJson from '../data/distribuicao_orgaos.json';
import tmaSp from '../data/airspace/tma_sp.geojson?raw';
import tmaRj from '../data/airspace/tma_rj.geojson?raw';
import corredor from '../data/airspace/corredor_ponte_aerea.geojson?raw';
import { geometriaPms, rotaPms, sentidoPista, proximaAutorizacao, distanciaAoMerge, type GeometriaPms, type SituacaoPms, PMS_PADRAO } from './pms';
import accCw from '../data/airspace/acc_cw.geojson?raw';
import accBs from '../data/airspace/acc_bs.geojson?raw';
import tmaSp2000 from '../data/variantes/tma_sp_2000.geojson?raw';
import setorizado from '../data/variantes/setorizado.geojson?raw';
import aipVigente from '../data/variantes/aip_vigente.geojson?raw';
import frequenciasJson from '../data/frequencias_ilustrativas.json';
import frequenciasAip from '../data/frequencias_aip.json';
import { distancia, norm360, rad, rumo, paraMagnetico, paraVerdadeiro, DECLINACAO_W_PADRAO } from './geo';
import { PROJ_CRCEA_SE, paraNM } from './projection';
import { type PerfilDemanda, simultaneas, TIPOS_CONHECIDOS } from './demanda';
import type { ItemRoteiro, Roteiro } from './roteiro';
import { avisosAcas, RegistroOcorrencias, PARAM_OCORRENCIA, PARAM_RA, type AvisoAcas, type PloteGravado } from './acas';
import { type Aeronave, type CategoriaEsteira, novaAeronave, passo, instruirProa, instruirNivel } from './sim';
import { STCA_ROTA, STCA_TMA, esteira, stca, type AlertaEsteira, type AlertaSTCA } from './alerts';
import { LogEventos } from './events';
import { EXTERNO, aplicar, estadoPara, novoRegistro, type AcaoHandoff, type EstadoSetor, type RegistroHandoff } from './handoff';
import { componenteCauda, machParaTasKt, razaoCurva, razaoCurvaPadrao, SEM_VENTO, tasParaCasKt, tasKtParaMach, type Vento } from './atmosfera';
import { desempenhoPadrao, limitarInstrucao, nivelNoTeto, parametrosEspera, razaoVerticalFpm, tasInstruidaKt, tasProgramadaKt, type FaseVoo, type ModeloDesempenho, type PerfilTipo, type VelocidadeInstruida } from './desempenho';
import { carregarVolumes, dentroPoligono, setorDono, type Delegacao, type Volume } from './airspace';

// ---------- dados ----------
interface Cabeceira { rwy: string; lat: number; lon: number; rumo_verdadeiro_deg: number }
interface Aerodromo { icao: string; nome: string; arp: { lat: number; lon: number }; elev_ft: number; cabeceiras: Cabeceira[]; paralelas: { pistas: string[]; esteira_pista_unica: boolean }[] }
export const AERODROMOS = (airportsJson as unknown as { aerodromos: Aerodromo[] }).aerodromos;
export const DELEGACAO = delegacaoJson as unknown as { fases: Delegacao[]; fase_vigente: string; titular: string };
const vols = (...arqs: string[]) => carregarVolumes(arqs.flatMap(t => JSON.parse(t).features), PROJ_CRCEA_SE);
/** Setores da variante AIP, na ordem do arquivo (tools/importar_setores_aip.py), filtrados por órgão. */
const SETORES_AIP: string[] = [...new Set((JSON.parse(aipVigente).features as { properties: { orgao: string } }[]).map(f => f.properties.orgao))];
const aip = (org: string) => SETORES_AIP.filter(s => s.startsWith(org + ' '));

/**
 * Espaços aéreos selecionáveis. `padrao`: polígonos ilustrativos da Fase 1. `tma-sp-2000`: variante histórica
 * pedida pelo idealizador (08/12/2026) — TMA-SP dos anos 2000 dividida em S1–S5 e VFR, RECONSTRUÇÃO ILUSTRATIVA
 * sem carta da época (tools/gerar_tma_sp_2000.py; docs/variante_tma_sp_2000.md). `apelidos`: troca o órgão da
 * delegação do corredor (delegacao.json fala em "APP-SP"; na variante, quem recebe é o S3).
 */
export interface EspacoAereo {
  id: string; nome: string; volumes: Volume[]; consoles: string[]; apelidos: Record<string, string>;
  /**
   * Agrupamentos prontos de setores num só console (treino: console único, alimentação, cruzamentos, finais).
   * Escolhas de projeto, a validar com o instrutor; o controlador também monta o seu marcando setores no painel.
   */
  agrupamentos?: { nome: string; setores: string[] }[];
}
export const ESPACOS: EspacoAereo[] = [
  { id: 'padrao', nome: 'Padrão (ilustrativo, Fase 1)', volumes: vols(tmaSp, tmaRj, corredor, accCw, accBs),
    consoles: ['APP-SP', 'APP-RJ', 'ACC-CW', 'ACC-BS'], apelidos: {} },
  { id: 'setorizado', nome: 'Setorizado (APP-SP, ACC-CW e ACC-BS por setor; ilustrativo)', volumes: vols(setorizado, tmaRj, corredor),
    consoles: ['APP-SP 1', 'APP-SP 2', 'APP-SP 3', 'APP-SP 4', 'APP-RJ', 'ACC-CW 1', 'ACC-CW 2', 'ACC-CW 3', 'ACC-CW 4', 'ACC-BS 1', 'ACC-BS 2', 'ACC-BS 3', 'ACC-BS 4'],
    // corredor SP-RJ: titular ACC-CW → setor 3 (leste baixo); delegado ao APP-SP → setor 2 (norte). Escolha de projeto.
    apelidos: { 'ACC-CW': 'ACC-CW 3', 'APP-SP': 'APP-SP 2' },
    agrupamentos: [
      { nome: 'APP-SP completo (console único)', setores: ['APP-SP 1', 'APP-SP 2', 'APP-SP 3', 'APP-SP 4'] },
      { nome: 'ACC-CW completo (console único)', setores: ['ACC-CW 1', 'ACC-CW 2', 'ACC-CW 3', 'ACC-CW 4'] },
      { nome: 'ACC-BS completo (console único)', setores: ['ACC-BS 1', 'ACC-BS 2', 'ACC-BS 3', 'ACC-BS 4'] },
      { nome: 'ACC-CW baixo (1 + 3)', setores: ['ACC-CW 1', 'ACC-CW 3'] },
      { nome: 'ACC-CW alto (2 + 4)', setores: ['ACC-CW 2', 'ACC-CW 4'] },
    ] },
  // Setores REAIS publicados: AIP Brasil ENR 2.1, AIRAC A 23-2026 (vigente 26/11/2026) — conferir edição vigente.
  // Geometria, limites verticais e frequências da AIP; sem corredor (não existe na AIP).
  // Os 3 cenários de treino (idealizador, 09/12/2026) são os 3 primeiros agrupamentos: APP-SP, APP-RJ e ACC; o que não
  // está no console do controlador segue automático, por regra (plano de voo, rotas, vetores).
  // Simplificações: docs/setorizacao_aip.md (CTR não importada, setores "F" alternativos fora — TMA-RJ 03F/04F entram como
  // frações do 03/04 —, prioridade do setor embutido).
  { id: 'aip-vigente', nome: 'AIP vigente (ENR 2.1, A 23-2026: APP-SP, APP-RJ, ACC-CW e ACC-BS por setor)', volumes: vols(aipVigente),
    consoles: SETORES_AIP, apelidos: {},
    agrupamentos: [
      { nome: 'Cenário APP-SP (13 setores, console único)', setores: aip('APP-SP') },
      { nome: 'Cenário APP-RJ (7 setores, console único)', setores: aip('APP-RJ') },
      { nome: 'Cenário ACC (ACC-CW + ACC-BS na área, console único)', setores: [...aip('ACC-CW'), ...aip('ACC-BS')] },
      { nome: 'APP-SP baixos (09 a 12, até FL100)', setores: ['APP-SP 09', 'APP-SP 10', 'APP-SP 11', 'APP-SP 12'] },
      { nome: 'ACC-CW na área do simulador (console único)', setores: aip('ACC-CW') },
      { nome: 'ACC-BS na área do simulador (console único)', setores: aip('ACC-BS') },
    ] },
  { id: 'tma-sp-2000', nome: 'TMA-SP anos 2000 (reconstrução ilustrativa)', volumes: vols(tmaSp2000, tmaRj, corredor, accCw, accBs),
    consoles: ['APP-SP S1', 'APP-SP S2', 'APP-SP S3', 'APP-SP S4', 'APP-SP S5', 'APP-SP VFR', 'APP-RJ', 'ACC-CW', 'ACC-BS'], apelidos: { 'APP-SP': 'APP-SP S3' },
    agrupamentos: [
      { nome: 'APP-SP completo (6 setores, console único)', setores: ['APP-SP S1', 'APP-SP S2', 'APP-SP S3', 'APP-SP S4', 'APP-SP S5', 'APP-SP VFR'] },
      { nome: 'Alimentação (S1 + S2)', setores: ['APP-SP S1', 'APP-SP S2'] },
      { nome: 'Cruzamentos: alimentação + transição/saída (S1 + S2 + S3)', setores: ['APP-SP S1', 'APP-SP S2', 'APP-SP S3'] },
      { nome: 'Finais (S4 + S5)', setores: ['APP-SP S4', 'APP-SP S5'] },
      { nome: 'IFR completo sem VFR (S1 a S5)', setores: ['APP-SP S1', 'APP-SP S2', 'APP-SP S3', 'APP-SP S4', 'APP-SP S5'] },
    ] },
];
/**
 * Frequência de cada órgão/setor. Variantes ilustrativas: FICTÍCIA (data/frequencias_ilustrativas.json). Variante
 * 'aip-vigente': a PUBLICADA na AIP ENR 2.1 (data/frequencias_aip.json; decisão do idealizador, 09/12/2026;
 * conferir edição vigente). Setor sem frequência própria usa a do órgão ("APP-SP 9" → "APP-SP").
 */
export const FREQUENCIAS: Record<string, string> = {
  ...(frequenciasJson as { frequencias: Record<string, string> }).frequencias,
  ...(frequenciasAip as { frequencias: Record<string, string> }).frequencias,
};
/**
 * Console de um controlador = um ou mais setores, escritos "APP-SP S1 + APP-SP S4" (agrupamento de setores
 * num só console). Os setores agrupados funcionam como um: a passagem entre eles é automática e interna.
 */
export const SEP_CONSOLE = ' + ';
export const setoresDoConsole = (c: string | null | undefined): string[] => c ? c.split('+').map(x => x.trim()).filter(Boolean) : [];
export const juntarConsole = (setores: string[]) => [...new Set(setores)].join(SEP_CONSOLE);
const freq1 = (o: string) => FREQUENCIAS[o] ?? FREQUENCIAS[o.split(' ')[0]] ?? null;
/** Frequência do setor; de um console agrupado, as frequências dos setores (acopladas) separadas por "/". */
export const frequencia = (orgao: string | null | undefined): string | null => {
  const ss = setoresDoConsole(orgao); if (!ss.length) return null;
  const fs = [...new Set(ss.map(freq1).filter((f): f is string => !!f))];
  return fs.length ? fs.join('/') : null;
};
/** "ACC-CW 2 (125,425)". */
export const comFrequencia = (orgao: string) => { const f = frequencia(orgao); return f ? `${orgao} (${f})` : orgao; };

/** Volumes do espaço em uso. O array é o mesmo objeto sempre (a tela o lê); `usarEspaco` troca o conteúdo. */
export const VOLUMES: Volume[] = [...ESPACOS[0].volumes];
export let ESPACO_ATIVO: EspacoAereo = ESPACOS[0];
export function usarEspaco(id: string): EspacoAereo {
  const e = ESPACOS.find(x => x.id === id) ?? ESPACOS[0];
  if (e !== ESPACO_ATIVO) { VOLUMES.splice(0, VOLUMES.length, ...e.volumes); ESPACO_ATIVO = e; }
  return e;
}
/** Setor dono no espaço em uso, com os apelidos da delegação aplicados. */
function dono(x: number, y: number, altFt: number, fase: Delegacao) {
  const s = setorDono(VOLUMES, x, y, altFt, fase, CENTROS_APP);
  return s && { ...s, orgao: ESPACO_ATIVO.apelidos[s.orgao] ?? s.orgao };
}
/** Centros para a regra "APP mais próximo" na fase com dois APPs (premissa a confirmar com a OPG). */
const centroDe = (nome: string) => { const a = ESPACOS[0].volumes.find(v => v.props.nome === nome)!.aneis[0];
  return { x: a.reduce((s, p) => s + p.x, 0) / a.length, y: a.reduce((s, p) => s + p.y, 0) / a.length }; };
export const CENTROS_APP: Record<string, { x: number; y: number }> = { 'APP-SP': centroDe('TMA-SP'), 'APP-RJ': centroDe('TMA-RJ') };

/** Cabeceira de pouso em uso por aeródromo — configuração ilustrativa do cenário, não da operação real. */
/**
 * Distribuição do tráfego pelos 4 órgãos (data/distribuicao_orgaos.json): pesos relativos do movimento de
 * jan/2024 do CGNA (APP-SP, APP-RJ, FIR BS, FIR CW). Indicativo: ver `_aviso` no arquivo.
 */
export const DISTRIBUICAO = distribuicaoJson as unknown as {
  pesos: Record<string, number>; aerodromos: Record<string, string[]>;
  mistura_app: { chegada: number; partida: number; ponte: number }; sobrevoo_meia_perna_nm: number;
};
/** Reparte n em partes inteiras proporcionais aos pesos (maiores restos; soma exata = n). */
export function repartir(n: number, pesos: Record<string, number>): Record<string, number> {
  const k = Object.keys(pesos), tot = k.reduce((t, x) => t + pesos[x], 0) || 1;
  const bruto = k.map(x => (n * pesos[x]) / tot), base = bruto.map(Math.floor);
  let falta = n - base.reduce((t, v) => t + v, 0);
  [...k.keys()].sort((a, b) => (bruto[b] - base[b]) - (bruto[a] - base[a])).forEach(i => { if (falta > 0) { base[i]++; falta--; } });
  return Object.fromEntries(k.map((x, i) => [x, base[i]]));
}
export const PISTAS_EM_USO: Record<string, string> = { SBSP: '17R', SBGR: '10L', SBKP: '15', SBRJ: '20L', SBGL: '10' };

export interface Ponto { x: number; y: number }
/** Aeródromos da área com elevação (ft) — altura para o nível de sensibilidade do ACAS. */
const ELEV_AERO = AERODROMOS.map(a => ({ ...paraNM(PROJ_CRCEA_SE, a.arp.lat, a.arp.lon), elev: (a as unknown as { elev_ft?: number }).elev_ft ?? 0 }));
export const pontoAero = (icao: string): Ponto => { const a = AERODROMOS.find(x => x.icao === icao)!; return paraNM(PROJ_CRCEA_SE, a.arp.lat, a.arp.lon); };
export function cabeceira(icao: string, rwy: string): Ponto & { rumo: number; elev: number } {
  const a = AERODROMOS.find(x => x.icao === icao)!, c = a.cabeceiras.find(x => x.rwy === rwy)!;
  return { ...paraNM(PROJ_CRCEA_SE, c.lat, c.lon), rumo: c.rumo_verdadeiro_deg, elev: a.elev_ft };
}
/** Ponto a `d` NM antes da cabeceira, no prolongamento do eixo (lado de onde vem a chegada). */
export const naFinal = (t: Ponto & { rumo: number }, d: number): Ponto =>
  ({ x: t.x - d * Math.sin(rad(t.rumo)), y: t.y - d * Math.cos(rad(t.rumo)) });

// ---------- fixos nomeados (sintéticos) ----------
/**
 * Nomes SINTÉTICOS por construção: têm dígito e não têm 5 letras, então não coincidem com designadores
 * reais (5 letras ou auxílio de 2–3 letras). Posições ilustrativas, derivadas das cabeceiras.
 *  - portões de chegada `G<aa><n>` (aa = 2 últimas letras do ICAO, n = 1..5), a 45 NM da cabeceira em uso,
 *    a −60°, −30°, 0°, +30°, +60° do prolongamento do eixo;
 *  - IF `I<aa><pista>` a 15 NM e fixo a 8 NM `F<aa><pista>`, para cada cabeceira dos 5 aeródromos;
 *  - ponte aérea na trilha do corredor: `PTE1E`/`PTE1`/`PTE1S` (SP→RJ: entrada, meio, saída) e `PTE2E`/`PTE2`/`PTE2S` (RJ→SP);
 *  - SID ilustrativa: fixo inicial `D<aa><pista>` a 8 NM da cabeceira no rumo de decolagem e portões de saída
 *    `S<aa><n>` a 45 NM, a −90°, −45°, 0°, +45°, +90° do rumo de decolagem da pista em uso;
 *  - Point Merge de SBGR (core/pms.ts): posições do PMS publicado, derivadas das cartas, com nomes sintéticos —
 *    entradas `GRW1–4` e `GRN1–2`, arcos `GRA1–6` e `GRB1–6`, merge point `GRM1`, depois dele `GR10A–B` e `GR28A–C`.
 */
export const PORTOES_AZ = [-60, -30, 0, 30, 60];
export const SAIDAS_AZ = [-90, -45, 0, 45, 90];
/** SID ilustrativa: distâncias (NM) da cabeceira — início da subida no radar, fixo D, portão de saída, fim. */
export const SID_NM = { inicio: 2, fixoD: 8, portao: 45, fim: 120 };
export const FIXOS = new Map<string, Ponto>();
const nomeIF = (icao: string, rwy: string) => `I${icao.slice(2)}${rwy}`;
const nomeF8 = (icao: string, rwy: string) => `F${icao.slice(2)}${rwy}`;
const nomePortao = (icao: string, k: number) => `G${icao.slice(2)}${k + 1}`;
function portao(icao: string, k: number): Ponto {
  const t = cabeceira(icao, PISTAS_EM_USO[icao]), az = norm360(t.rumo + 180 + PORTOES_AZ[k]);
  return { x: t.x + 45 * Math.sin(rad(az)), y: t.y + 45 * Math.cos(rad(az)) };
}
const nomeD = (icao: string, rwy: string) => `D${icao.slice(2)}${rwy}`;
const nomeSaida = (icao: string, k: number) => `S${icao.slice(2)}${k + 1}`;
/** Ponto a `d` NM da cabeceira no rumo de decolagem (lado oposto ao da final). */
const naDecolagem = (t: Ponto & { rumo: number }, d: number): Ponto => ({ x: t.x + d * Math.sin(rad(t.rumo)), y: t.y + d * Math.cos(rad(t.rumo)) });
function saida(icao: string, k: number): Ponto {
  const t = cabeceira(icao, PISTAS_EM_USO[icao]), az = norm360(t.rumo + SAIDAS_AZ[k]);
  return { x: t.x + SID_NM.portao * Math.sin(rad(az)), y: t.y + SID_NM.portao * Math.cos(rad(az)) };
}
/**
 * Eixo do corredor SP-RJ, lido do próprio polígono (data/airspace/corredor_ponte_aerea.geojson): centro e rumo
 * verdadeiro do lado comprido no sentido SP→RJ. Desde 08/12/2026 o eixo é 090/270°M (068/248°V com 22°W),
 * suposição de desenho a conferir na AIP ENR 3 (tools/gerar_espaco_ilustrativo.py).
 */
export const EIXO_CORREDOR = (() => {
  const c = (JSON.parse(corredor).features[0].geometry.coordinates[0] as number[][]).slice(0, 4).map(([lon, lat]) => paraNM(PROJ_CRCEA_SE, lat, lon));
  return { x: c.reduce((a, p) => a + p.x, 0) / 4, y: c.reduce((a, p) => a + p.y, 0) / 4, rumoV: rumo(c[0].x, c[0].y, c[1].x, c[1].y) };
})();
/** Distância (NM) dos fixos de entrada e saída da ponte ao centro do corredor, ao longo do eixo. Escolha de projeto. */
export const PONTE_ENTRADA_NM = 25;
/**
 * Ponto da trilha da ponte: `ao_longo` NM do centro do corredor no sentido do voo, 5 NM à direita do eixo
 * (trilhas paralelas por sentido, ilustrativo; dentro do corredor de 30 NM).
 */
const trilhaPonte = (deSP: boolean, aoLongo: number): Ponto => {
  const r = norm360(EIXO_CORREDOR.rumoV + (deSP ? 0 : 180));
  return { x: EIXO_CORREDOR.x + aoLongo * Math.sin(rad(r)) + 5 * Math.sin(rad(r + 90)), y: EIXO_CORREDOR.y + aoLongo * Math.cos(rad(r)) + 5 * Math.cos(rad(r + 90)) };
};
for (const icao of Object.keys(PISTAS_EM_USO)) {
  PORTOES_AZ.forEach((_, k) => FIXOS.set(nomePortao(icao, k), portao(icao, k)));
  SAIDAS_AZ.forEach((_, k) => FIXOS.set(nomeSaida(icao, k), saida(icao, k)));
  for (const c of AERODROMOS.find(a => a.icao === icao)!.cabeceiras) {
    const t = cabeceira(icao, c.rwy);
    FIXOS.set(nomeIF(icao, c.rwy), naFinal(t, 15)); FIXOS.set(nomeF8(icao, c.rwy), naFinal(t, 8)); FIXOS.set(nomeD(icao, c.rwy), naDecolagem(t, SID_NM.fixoD));
  }
}
/**
 * Point Merge das chegadas de SBGR (core/pms.ts; AIC N 50/2024, 4.2.1.1 e 5): geometria do PMS publicado
 * (merge point SANPA ao norte-noroeste de SBGR, arcos ao norte dele), derivada das cartas STAR. Os arcos não
 * dependem da pista; o trecho depois do merge point segue o sentido de pouso da pista em uso.
 */
export const PMS_AERODROMO = 'SBGR';
export const GEOMETRIA_PMS: GeometriaPms = geometriaPms((lat, lon) => paraNM(PROJ_CRCEA_SE, lat, lon));
/** Nomes dos pontos dos arcos: quem acabou de passar por um deles está na perna de sequenciamento. */
const NOMES_PERNA_PMS = new Set([...GEOMETRIA_PMS.pernaA, ...GEOMETRIA_PMS.pernaB].map(p => p.nome));
{
  const g = GEOMETRIA_PMS;
  for (const f of [g.merge, ...g.entradaA, ...g.pernaA, ...g.entradaB, ...g.pernaB, ...g.aposMerge['10'], ...g.aposMerge['28']]) FIXOS.set(f.nome, { x: f.x, y: f.y });
}
for (const [n, deSP] of [['PTE1', true], ['PTE2', false]] as const) {
  FIXOS.set(`${n}E`, trilhaPonte(deSP, -PONTE_ENTRADA_NM)); FIXOS.set(n, trilhaPonte(deSP, 0)); FIXOS.set(`${n}S`, trilhaPonte(deSP, PONTE_ENTRADA_NM));
}

// ---------- tipos do cenário ----------
/** Fixo da rota: altitude a cruzar e, opcional, restrição de velocidade (kt CAS). Sem `kt`, vale o programa do tipo. */
export interface Fixo extends Ponto { altFt: number; kt?: number; nome?: string }
export type Fluxo = 'chegada' | 'partida' | 'ponte' | 'sobrevoo';
export interface Trafego {
  a: Aeronave; fluxo: Fluxo; rota: Fixo[]; i: number;
  destino?: string; pista?: string; thr?: Ponto;
  /** Partida: aeródromo de origem (a pista é a de decolagem). */
  origem?: string;
  dono: string | null; volume: string | null;
  /** Controle e comunicação (handoff/TOC). */
  ho: RegistroHandoff;
  /** Próximo órgão previsto e em quantos segundos (atualizado a cada varredura). */
  proximo: { orgao: string; emS: number } | null;
  /** Perfil de desempenho do tipo (provedor configurado). */
  perf: PerfilTipo;
  /** Velocidade instruída pelo controle (IAS/CAS ou Mach) — ALVO; sem ela, vale o programa do tipo. */
  velInstruida?: VelocidadeInstruida;
  /** Nível/altitude instruído (ft): substitui o nível dos fixos sem tirar a aeronave da rota. */
  nivelInstruido?: number;
  /** Espera em curso (direita, perna por tempo). */
  espera?: Espera;
  /** Plano de voo: código SSR e nível de saída coordenado (XFL). CFL fica em `a.cfl`. */
  pv: PlanoVoo;
  /** Aeronave sob instrução do operador: deixa de seguir a rota automática. */
  manual: boolean;
  /** Órgão para o qual o tráfego foi gerado (sobrevoo de ACC): a regeneração mantém o mesmo órgão. */
  alvo?: string;
  /** Point Merge: instante (s) em que a chegada entrou na perna de sequenciamento. */
  pmsEntrouS?: number;
  /** RA do TCAS em curso (roteiros com `respostaRa`): sentido fixo desde o início, relato e retorno. */
  ra?: { sentido: 'SUBIR' | 'DESCER'; intruso: string; desdeS: number; relatoS: number | null; fimS: number | null; nivelRetorno: number };
}
export interface PlanoVoo { ssr: string; xfl?: number; xflCom?: string }
/**
 * Espera simplificada: entrada direta (sem paralela/deslocada), curvas à direita, afastamento por tempo
 * contado depois da curva. Fases: `indo` ao fixo → `curvaSaida` → `afastamento` → `curvaVolta` → `indo`.
 */
export interface Espera { fixo: string; x: number; y: number; aproximacao: number; fase: 'indo' | 'curvaSaida' | 'afastamento' | 'curvaVolta'; decorridoS: number; voltas: number }
export type TipoInstrucao = 'proa' | 'nivel' | 'velocidade' | 'mach' | 'rota' | 'direto' | 'espera' | 'ssr' | 'xfl' | 'pista' | 'frequencia';
/** Códigos que o controle não atribui (interferência ilícita, falha de comunicação, emergência; Anexo 10 Vol. IV — conferir). */
export const SSR_RESERVADOS = ['7500', '7600', '7700'];
type Base = Omit<Trafego, 'a' | 'perf' | 'ho' | 'proximo' | 'pv'>;

export interface Plote { x: number; y: number; altFt: number; gsKt: number; proa: number; vsFpm: number }

const TIPOS: { tipo: string; est: CategoriaEsteira; p: number }[] = [
  { tipo: 'A320', est: 'M', p: 30 }, { tipo: 'B738', est: 'M', p: 25 }, { tipo: 'E195', est: 'M', p: 15 },
  { tipo: 'AT76', est: 'M', p: 8 }, { tipo: 'A321', est: 'M', p: 10 }, { tipo: 'B763', est: 'H', p: 5 },
  { tipo: 'B77W', est: 'H', p: 4 }, { tipo: 'A332', est: 'H', p: 2 }, { tipo: 'C208', est: 'L', p: 1 },
];
/**
 * Tipo vindo da grade SIROS (`core/grade.ts`) fora da mistura: esteira pela tabela de tipos conhecidos
 * (`core/demanda.ts`, ICAO Doc 8643 — conferir edição vigente); desconhecido → M. O desempenho vem do OpenAP
 * (ou do A320, marcado "estimado", se o tipo não tiver dados).
 */
const tipoDaGrade = (tipo: string): { tipo: string; est: CategoriaEsteira } => ({ tipo, est: TIPOS_CONHECIDOS[tipo]?.est ?? 'M' });
/** Prefixos escolhidos para serem fictícios (não conferidos contra o ICAO Doc 8585). */
const PREFIXOS = ['SIM', 'TRN', 'EXR', 'CRX'];

/** PRNG reprodutível (mulberry32): mesmo seed → mesmo cenário (teste e reprodução de exercício). */
export function prng(seed: number) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export interface ConfigCenario {
  n: number;                 // aeronaves simultâneas (mantido constante: quem termina reentra)
  seed: number;
  periodoVarreduraS: number; // 4–5 s (prompt principal)
  fase: string;              // fase de delegação do corredor (delegacao.json)
  vento: Vento;              // vento uniforme do cenário (F1: um só vetor para toda a área e altitudes)
  modelo?: ModeloDesempenho; // provedor de desempenho; sem ele, o padrão definido em tempo de execução (OpenAP)
  /** Console do operador (ex.: APP-SP). Esse setor faz o handoff à mão; os demais são automáticos. null = todos automáticos. */
  operador: string | null;
  handoff: ConfigHandoff;
  /** Razão de curva: 'desempenho' (25° de inclinação, máx. 3°/s) ou 'padrao' (3°/s até 14.000 ft, 1,5°/s acima — critério do ATM002), por exercício. */
  curva: 'desempenho' | 'padrao';
  /**
   * Perfil de demanda importado (VRA/SIROS, `core/demanda.ts`). Com ele, chegadas e ponte saem das taxas
   * por hora (Lei de Little) e a mistura de tipos, do arquivo; os sobrevoos continuam 40% de `n` (não
   * derivados do arquivo). Sem ele (null), a mistura fixa de sempre.
   */
  demanda: PerfilDemanda | null;
  /**
   * Declinação magnética (° W). Interno em graus verdadeiros; proa instruída, proa exibida e regra
   * semicircular em graus magnéticos. Padrão 22° W (decisão do idealizador; ver `core/geo.ts`).
   */
  declinacaoW: number;
  /**
   * Cenário pronto (FO-01 a FO-06, `core/roteiro.ts`): lista fixa de aeronaves com hora de entrada; quem
   * termina sai (não reentra). Com ele, `n` e `demanda` são ignorados. null = mistura de sempre.
   */
  roteiro: Roteiro | null;
  /** Espaço aéreo (`ESPACOS`): 'padrao' ou 'tma-sp-2000'. Vale para a página toda (a tela desenha o mesmo). */
  espaco: string;
  /** Consoles com controlador humano em todas as telas abertas (várias telas, core/espelho.ts). null = só `operador`. */
  consolesHumanos: string[] | null;
  /**
   * Point Merge nas chegadas de SBGR (core/pms.ts, AIC N 50/2024): rota portão → perna de sequenciamento →
   * merge point → IF. Desligado: chegada direta do portão ao IF, como antes.
   */
  pms: boolean;
}
/**
 * Tempos do handoff automático dos setores vizinhos. VALORES DE PROJETO, a validar com as cartas de acordo
 * operacional (LoA) e a ICA 100-37 — conferir edição vigente. Não são critério de reprovação.
 */
export interface ConfigHandoff {
  antecedenciaS: number;     // oferta quando faltam até N s para cruzar o limite (previsão pela rota)
  aceiteAutoS: number;       // setor automático aceita N s depois da oferta
  tocAutoS: number;          // setor automático transfere a comunicação N s depois do aceite
  twrNm: number;             // chegada: APP transfere à TWR a N NM da cabeceira (ilustrativo)
}
export const CONFIG_HANDOFF_PADRAO: ConfigHandoff = { antecedenciaS: 120, aceiteAutoS: 8, tocAutoS: 5, twrNm: 6 };
export const CONFIG_CENARIO_PADRAO: ConfigCenario = { n: 60, seed: 7, periodoVarreduraS: 4.5, fase: DELEGACAO.fase_vigente, vento: SEM_VENTO, operador: null, handoff: CONFIG_HANDOFF_PADRAO, curva: 'desempenho', demanda: null, declinacaoW: DECLINACAO_W_PADRAO, roteiro: null, espaco: 'padrao', consolesHumanos: null, pms: true };

/**
 * Acompanhamento de um cenário pronto (só com `roteiro`): dados brutos para `assessment/metricas_roteiro.ts`.
 * Distâncias em NM, tempos em s de simulação.
 */
export interface AcompanhamentoRoteiro {
  aeronaves: Map<string, { item: number; fluxo: Fluxo; esteira: CategoriaEsteira; entrouS: number; planejadaNm: number; voadaNm: number; esperaS: number; saiuS?: number; manualAoSair?: boolean }>;
  /** Menor distância horizontal entre duas aeronaves com menos de 1.000 ft de diferença vertical. */
  menorSep: { a: string; b: string; horizNm: number; vertFt: number; tS: number } | null;
  /** Chegadas que cruzaram a cabeceira pela rota (ordem de pouso). */
  pousos: { id: string; tS: number; esteira: CategoriaEsteira; grupo: string; gsKt: number }[];
  /**
   * Pedidos do piloto (FO-06 passos 3 e 4): hora em que o pedido ficou pronto (`pedidoS`), em que o
   * pseudopiloto o falou (`faladoS`) e da primeira instrução compatível depois da fala (`atendidoS`).
   */
  pedidos: PedidoPiloto[];
}

/**
 * Conteúdo de um pedido do piloto (o que ele solicita). Regra de "atendido" (escolha de projeto; evidência,
 * não critério): primeira instrução ACEITA depois da fala que
 *  - nivel: nível/altitude igual ao pedido;
 *  - desvio: proa do lado pedido, afastada da proa no momento da fala por pelo menos metade dos graus pedidos;
 *  - direto: direto ao fixo pedido;
 *  - descida: nível/altitude abaixo da altitude no momento da fala (descida antecipada).
 */
export type ConteudoPedido =
  | { tipo: 'nivel'; nivelFt: number }
  | { tipo: 'desvio'; lado: 'D' | 'E'; graus: number }
  | { tipo: 'direto'; fixo: string }
  | { tipo: 'descida' };
/** `n`: número do pedido no exercício (identifica a fala); `refFala`: proa magnética (desvio) ou altitude (descida) na hora da fala. */
export type PedidoPiloto = ConteudoPedido & {
  n: number; id: string; motivo: string; pedidoS: number; faladoS: number | null; falouPor: string | null; atendidoS: number | null; refFala: number | null;
};

/** Resumo curto do pedido para o log e a ficha ("FL390", "desvio 20° à direita", "direto GSP3", "descida"). */
export function descreverPedido(p: ConteudoPedido): string {
  switch (p.tipo) {
    case 'nivel': return `FL${String(Math.round(p.nivelFt / 100)).padStart(3, '0')}`;
    case 'desvio': return `desvio ${p.graus}° à ${p.lado === 'D' ? 'direita' : 'esquerda'}`;
    case 'direto': return `direto ${p.fixo}`;
    case 'descida': return 'descida antecipada';
  }
}

// ---------- simulação ----------
export class Simulacao {
  readonly trafegos: Trafego[] = [];
  readonly log = new LogEventos();
  /** Histórico de plotes por aeronave (o último é a posição exibida). */
  readonly plotes = new Map<string, Plote[]>();
  /** Avisos ACAS (TA/RA) do último passo — de bordo; não aparecem na tela do controlador (core/acas.ts). */
  avisosAcas: AvisoAcas[] = [];
  /** Ocorrências (TA, RA ou perda de separação) com o pacote de revisualização radar (core/acas.ts). */
  readonly ocorrencias = new RegistroOcorrencias();
  alertasSTCA: AlertaSTCA[] = [];
  alertasEsteira: AlertaEsteira[] = [];
  tS = 0;
  private proxVarredura = 0;
  private seq = 100;
  private seqSsr = 0o4101;
  private rnd: () => number;
  /** Itens do roteiro ainda por entrar, em ordem de `entraS`. */
  private agenda: { it: ItemRoteiro; k: number }[] = [];
  /** Pedidos de nível ainda por fazer: hora (s), aeronave, nível e motivo. */
  private pedidosAgendados: { tS: number; id: string; p: NonNullable<ItemRoteiro['pedido']> }[] = [];
  private desviosAgendados: { tS: number; id: string; nivelFt: number }[] = [];
  /** Só com roteiro. */
  readonly acomp: AcompanhamentoRoteiro | null;
  cfg: ConfigCenario;
  readonly modelo: ModeloDesempenho;

  constructor(cfg: Partial<ConfigCenario> = {}) {
    this.cfg = { ...CONFIG_CENARIO_PADRAO, ...cfg };
    const esp = usarEspaco(this.cfg.espaco);
    if (esp.id !== 'padrao') this.log.add(0, 'sistema', `Espaço aéreo: ${esp.nome} — polígonos de reconstrução, não são limites oficiais`, { espaco: esp.id });
    this.modelo = this.cfg.modelo ?? desempenhoPadrao();
    // fonia na janela da ocorrência: tudo que foi dito/registrado entre o início da gravação e o fechamento
    this.ocorrencias.aoFechar = o => {
      const de = o.inicioS - PARAM_OCORRENCIA.antesS, ate = o.fimS ?? this.tS;
      o.comunicacoes = this.log.lista().filter(e => e.tSimS >= de && e.tSimS <= ate && e.tipo !== 'transferencia' && e.tipo !== 'stca' && e.tipo !== 'esteira')
        .map(e => ({ tS: e.tSimS, tipo: e.tipo, texto: e.texto, envolve: o.par.includes(String(e.dados?.id ?? '')) || o.par.some(id => e.texto.includes(id)), canal: 'fonia' as const }));
    };
    this.rnd = prng(this.cfg.seed);
    this.acomp = this.cfg.roteiro ? { aeronaves: new Map(), menorSep: null, pousos: [], pedidos: [] } : null;
    if (this.cfg.roteiro) {
      const r = this.cfg.roteiro;
      this.log.add(0, 'sistema', `${r.fo === 'GRADE' ? 'Grade de voos' : 'Cenário pronto'} ${r.id} (${r.fo}, passo ${r.passo}): ${r.nome} — ${r.itens.length} aeronaves ${r.fo === 'GRADE' ? 'da grade SIROS/ANAC (indicativos reais)' : 'fictícias'}, seed ${this.cfg.seed}, console sugerido ${r.console ?? 'nenhum (observação)'}`,
        { roteiro: r.id, fo: r.fo });
      this.agenda = r.itens.map((it, k) => ({ it, k })).sort((p, q) => (p.it.entraS ?? 0) - (q.it.entraS ?? 0));
      this.entrarAgendados(); this.atualizarDonos(false);
      for (const tr of this.trafegos) tr.ho = novoRegistro(tr.dono ?? EXTERNO);
      this.varrer();
      return;
    }
    this.log.add(0, 'sistema', `Cenário F1 (fictício, polígonos ilustrativos): ${this.cfg.n} aeronaves, seed ${this.cfg.seed}, fase ${this.cfg.fase} do corredor`);
    this.popular();
  }

  get fase(): Delegacao { return DELEGACAO.fases.find(f => f.fase === this.cfg.fase)!; }
  private dono(x: number, y: number, altFt: number) { return dono(x, y, altFt, this.fase); }
  setFase(f: string) { this.cfg.fase = f; this.log.add(this.tS, 'sistema', `Fase de delegação do corredor: ${this.fase.descricao}`); }

  // --- geração ---
  /** Verdadeiro → magnético com a declinação do cenário. */
  magnetico(v: number) { return paraMagnetico(v, this.cfg.declinacaoW); }
  /** Magnético → verdadeiro com a declinação do cenário. */
  verdadeiro(m: number) { return paraVerdadeiro(m, this.cfg.declinacaoW); }

  private indicativo() { return `${PREFIXOS[Math.floor(this.rnd() * PREFIXOS.length)]}${this.seq++}`; }
  /** Código SSR fictício: sequência octal 4101–4777 (faixa escolhida para o simulador, não a alocação real). */
  private ssr() {
    if (this.seqSsr > 0o4777) this.seqSsr = 0o4101;
    return (this.seqSsr++).toString(8);
  }
  private tipo() {
    const tab = this.cfg.demanda?.tipos.length ? this.cfg.demanda.tipos : TIPOS, tot = tab.reduce((s, t) => s + t.p, 0);
    let r = this.rnd() * tot; for (const t of tab) if ((r -= t.p) < 0) return t; return tab[0];
  }

  /** `comIF = false`: a entrada já termina num IAF perto da final (Point Merge: LOMEN/UTKUG) e segue direto ao fixo de 8 NM. */
  private rotaChegada(icao: string, entrada: Fixo[], pista = PISTAS_EM_USO[icao], comIF = true): { rota: Fixo[]; thr: Ponto; pista: string } {
    const t = cabeceira(icao, pista);
    const IF = { ...naFinal(t, 15), nome: nomeIF(icao, pista) }, F8 = { ...naFinal(t, 8), nome: nomeF8(icao, pista) };
    // rampa de 3° ≈ 318 ft/NM: 15 NM ≈ 4.800 ft, 8 NM ≈ 2.500 ft acima da cabeceira
    return { pista, thr: t, rota: [...entrada,
      // restrições de velocidade ilustrativas: 180 kt no IF, 160 kt a 8 NM; na cabeceira, a de aproximação do tipo
      ...(comIF ? [{ ...IF, altFt: t.elev + 4800, kt: 180 }] : []), { ...F8, altFt: t.elev + 2500, kt: 160 }, { x: t.x, y: t.y, altFt: t.elev + 50, nome: `RW${pista}` }] };
  }

  private novaChegada(icao: string, kFixo?: number): Base {
    const t = cabeceira(icao, PISTAS_EM_USO[icao]);
    // entrada por um dos 5 portões nomeados a 45 NM (−60° a +60° do prolongamento do eixo)
    let k = kFixo ?? Math.min(PORTOES_AZ.length - 1, Math.floor(this.rnd() * PORTOES_AZ.length));
    if (this.cfg.pms && icao === PMS_AERODROMO) {
      // Point Merge (core/pms.ts): a chegada aparece no início da transição da STAR — fluxo oeste (MOLLE 1A) no
      // arco externo, fluxo norte (VUNOX 1A/1C) no interno. O lado do portão sorteado escolhe o fluxo; o do
      // eixo (0°) vai a um dos lados: metade para cada arco (decisão de projeto; o rateio real não é publicado).
      if (PORTOES_AZ[k] === 0) k += this.rnd() < 0.5 ? -1 : 1;
      const entrada = rotaPms(GEOMETRIA_PMS, PORTOES_AZ[k] < 0 ? 'A' : 'B', sentidoPista(PISTAS_EM_USO[icao]));
      const { rota, thr, pista } = this.rotaChegada(icao, entrada, PISTAS_EM_USO[icao], false);
      return { fluxo: 'chegada', rota, i: 0, destino: icao, pista, thr, dono: null, volume: null, manual: false };
    }
    const e = { ...portao(icao, k), nome: nomePortao(icao, k), altFt: t.elev + 11000, kt: 250 };   // restrição de 250 kt na entrada (ilustrativa, típica de STAR)
    const { rota, thr, pista } = this.rotaChegada(icao, [e]);
    return { fluxo: 'chegada', rota, i: 0, destino: icao, pista, thr, dono: null, volume: null, manual: false };
  }

  /**
   * Partida por SID ILUSTRATIVA (não é procedimento publicado): aparece no radar a 2 NM da cabeceira, a
   * 1.500 ft sobre o aeródromo; sobe no rumo da pista até o fixo D (8 NM, +5.000 ft), vai ao portão de saída
   * (45 NM) no nível de saída da TMA e segue no mesmo azimute até 120 NM, subindo ao cruzeiro.
   * Níveis pela regra semicircular do rumo MAGNÉTICO (ICA 100-12; conferir): saída FL170 (ímpar) / FL180 (par),
   * cruzeiro FL330–370 ímpar / FL340–380 par. Velocidade: programa de subida do tipo, 250 kt abaixo do FL100.
   */
  private novaPartida(icao: string, kFixo?: number): Base {
    const pista = PISTAS_EM_USO[icao], t = cabeceira(icao, pista), elev = t.elev;
    const k = kFixo ?? Math.min(SAIDAS_AZ.length - 1, Math.floor(this.rnd() * SAIDAS_AZ.length));
    const s = saida(icao, k), impar = this.magnetico(rumo(t.x, t.y, s.x, s.y)) < 180;
    const az = norm360(t.rumo + SAIDAS_AZ[k]), fim = { x: t.x + SID_NM.fim * Math.sin(rad(az)), y: t.y + SID_NM.fim * Math.cos(rad(az)) };
    const cruz = (impar ? [33000, 35000, 37000] : [34000, 36000, 38000])[Math.floor(this.rnd() * 3)];
    const rota: Fixo[] = [
      { ...naDecolagem(t, SID_NM.inicio), altFt: elev + 1500, kt: 180 },
      { ...naDecolagem(t, SID_NM.fixoD), altFt: elev + 5000, nome: nomeD(icao, pista) },
      { ...s, altFt: impar ? 17000 : 18000, nome: nomeSaida(icao, k) },
      { ...fim, altFt: cruz },
    ];
    return { fluxo: 'partida', rota, i: 0, origem: icao, pista, dono: null, volume: null, manual: false };
  }

  private novaPonte(deSP: boolean): Base {
    const [orig, dest] = deSP ? ['SBSP', 'SBRJ'] : ['SBRJ', 'SBSP'];
    const o = pontoAero(orig), d = pontoAero(dest), r = rumo(o.x, o.y, d.x, d.y);
    const sai = { x: o.x + 8 * Math.sin(rad(r)), y: o.y + 8 * Math.cos(rad(r)), altFt: 6000 };
    // semicircular (ICA 100-12 / Anexo 2: rumo MAGNÉTICO 000–179 → níveis ímpares) — conferir edição vigente.
    // Rumo de referência: o da trilha no corredor (090°M SP→RJ, 270°M RJ→SP).
    const cruz = this.magnetico(norm360(EIXO_CORREDOR.rumoV + (deSP ? 0 : 180))) < 180 ? 15000 : 16000;
    const n = deSP ? 'PTE1' : 'PTE2';
    // trilha no eixo do corredor: entrada (nível de cruzeiro), meio, saída (já descendo, 11.000 ft)
    const corr: Fixo[] = [
      { ...trilhaPonte(deSP, -PONTE_ENTRADA_NM), altFt: cruz, nome: `${n}E` },
      { ...trilhaPonte(deSP, 0), altFt: cruz, nome: n },
      { ...trilhaPonte(deSP, PONTE_ENTRADA_NM), altFt: 11000, nome: `${n}S` },
    ];
    const { rota, thr, pista } = this.rotaChegada(dest, [sai, ...corr]);
    return { fluxo: 'ponte', rota, i: 0, destino: dest, pista, thr, dono: null, volume: null, manual: false };
  }

  /**
   * Sobrevoo de um ACC: sorteia um ponto dentro dos setores do órgão (espaço em uso, sem os complementos) e
   * cruza-o num rumo sorteado, com `sobrevoo_meia_perna_nm` antes e depois; nível semicircular FL330–FL390.
   * Sem setores do órgão (ou 200 tentativas sem acerto): cai no sobrevoo genérico.
   */
  private novoSobrevooOrgao(org: string): Base {
    const vs = VOLUMES.filter(v => v.props.orgao.split(' ')[0] === org && !v.props.nome.includes('(complemento)'));
    if (!vs.length) return { ...this.novoSobrevoo(), alvo: org };
    const pts = vs.flatMap(v => v.aneis.flat());
    const [x0, x1, y0, y1] = [Math.min(...pts.map(p => p.x)), Math.max(...pts.map(p => p.x)), Math.min(...pts.map(p => p.y)), Math.max(...pts.map(p => p.y))];
    for (let k = 0; k < 200; k++) {
      const x = x0 + this.rnd() * (x1 - x0), y = y0 + this.rnd() * (y1 - y0);
      if (!vs.some(v => dentroPoligono(x, y, v.aneis))) continue;
      const az = this.rnd() * 360, L = DISTRIBUICAO.sobrevoo_meia_perna_nm, dx = Math.sin(rad(az)), dy = Math.cos(rad(az));
      const e = { x: x - L * dx, y: y - L * dy }, s = { x: x + L * dx, y: y + L * dy };
      const leste = this.magnetico(az) < 180;
      const fl = (leste ? [330, 350, 370, 390] : [340, 360, 380])[Math.floor(this.rnd() * (leste ? 4 : 3))] * 100;
      return { fluxo: 'sobrevoo', rota: [{ ...e, altFt: fl }, { x, y, altFt: fl }, { ...s, altFt: fl }], i: 1, dono: null, volume: null, manual: false, alvo: org };
    }
    return { ...this.novoSobrevoo(), alvo: org };
  }

  private novoSobrevoo(): Base {
    const az = this.rnd() * 360, R = 230, desvio = this.rnd() * 120 - 60;
    const e = { x: R * Math.sin(rad(az)), y: R * Math.cos(rad(az)) };
    const az2 = norm360(az + 180 + desvio), s = { x: R * Math.sin(rad(az2)), y: R * Math.cos(rad(az2)) };
    const leste = this.magnetico(rumo(e.x, e.y, s.x, s.y)) < 180;   // semicircular pelo rumo magnético
    const fl = (leste ? [330, 350, 370, 390] : [340, 360, 380])[Math.floor(this.rnd() * (leste ? 4 : 3))] * 100;
    return { fluxo: 'sobrevoo', rota: [{ ...e, altFt: fl }, { ...s, altFt: fl }], i: 1, dono: null, volume: null, manual: false };
  }

  private criar(base: Base, tipoFixo?: string, ind?: string): Trafego {
    const t = (tipoFixo && (TIPOS.find(x => x.tipo === tipoFixo) ?? tipoDaGrade(tipoFixo))) || this.tipo(), perf = this.modelo.perfil(t.tipo);
    // nível acima do teto do tipo → maior nível do mesmo sentido que cabe (ex.: turboélice em sobrevoo)
    const rota = base.rota.map(f => ({ ...f, altFt: nivelNoTeto(f.altFt, perf.tetoFt) }));
    const p0 = rota[0], p1 = rota[Math.min(1, rota.length - 1)], proa = rumo(p0.x, p0.y, p1.x, p1.y);
    const gs = tasProgramadaKt(perf, 'cruzeiro', p0.altFt, p0.kt) + componenteCauda(this.cfg.vento, proa);
    const a = novaAeronave({
      id: ind ?? this.indicativo(), x: p0.x, y: p0.y, altFt: p0.altFt, gsKt: gs, proa,
      tipo: t.tipo, esteira: t.est, destino: base.destino, pista: base.pista,
    });
    const dono = this.dono(a.x, a.y, a.altFt)?.orgao ?? EXTERNO;
    return { ...base, rota, a, perf, ho: novoRegistro(dono), proximo: null, pv: { ssr: this.ssr() } };
  }

  /**
   * Item `reta` do roteiro: passa por `por` com rumo magnético `rumoM`, `emS` s depois de entrar. Início
   * calculado para trás com a TAS programada no nível inicial (sem vento); com mudança de nível, a TAS média
   * entre o nível inicial e o do ponto (aproximação: o objetivo é criar a situação, não um encontro exato).
   */
  private novaReta(it: Extract<ItemRoteiro, { k: 'reta' }>, perf: PerfilTipo): Base {
    const rv = this.verdadeiro(it.rumoM), nP = it.nivelEmPFt ?? it.nivelFt, nF = it.nivelFinalFt ?? nP;
    const tas = (tasProgramadaKt(perf, 'cruzeiro', it.nivelFt) + tasProgramadaKt(perf, 'cruzeiro', nP)) / 2;
    const d = tas * it.emS / 3600, sx = Math.sin(rad(rv)), sy = Math.cos(rad(rv)), dep = it.depoisNm ?? 80;
    return { fluxo: 'sobrevoo', i: 1, dono: null, volume: null, manual: false, rota: [
      { x: it.por.x - d * sx, y: it.por.y - d * sy, altFt: it.nivelFt },
      { x: it.por.x, y: it.por.y, altFt: nP },
      { x: it.por.x + dep * sx, y: it.por.y + dep * sy, altFt: nF },
    ] };
  }

  /** Cria os itens do roteiro cuja hora de entrada chegou. */
  private entrarAgendados() {
    while (this.agenda.length && (this.agenda[0].it.entraS ?? 0) <= this.tS) {
      const { it, k: item } = this.agenda.shift()!;
      const base = it.k === 'chegada' ? this.novaChegada(it.aero, it.portao)
        : it.k === 'partida' ? this.novaPartida(it.aero, it.saida)
        : it.k === 'ponte' ? this.novaPonte(it.deSP)
        : this.novaReta(it, this.modelo.perfil(it.tipo ?? 'A320'));
      const tr = this.criar(base, it.tipo, it.ind);
      this.trafegos.push(tr);
      let plan = 0, p: Ponto = tr.a;
      for (let k = tr.i; k < tr.rota.length; k++) { plan += distancia(p.x, p.y, tr.rota[k].x, tr.rota[k].y); p = tr.rota[k]; }
      if (it.pedido) this.pedidosAgendados.push({ tS: this.tS + it.pedido.aposS, id: tr.a.id, p: it.pedido });
      if (it.desvioNivel) this.desviosAgendados.push({ tS: this.tS + it.desvioNivel.aposS, id: tr.a.id, nivelFt: it.desvioNivel.nivelFt });
      this.acomp!.aeronaves.set(tr.a.id, { item, fluxo: tr.fluxo, esteira: tr.a.esteira, entrouS: this.tS, planejadaNm: plan, voadaNm: 0, esperaS: 0 });
      if (this.tS > 0) this.log.add(this.tS, 'sistema', `${tr.a.id} entrou no cenário (${tr.fluxo})`, { id: tr.a.id });
    }
  }

  /**
   * Pedidos do piloto (roteiro): na hora marcada, o pedido fica PRONTO e aparece na estação do pseudopiloto,
   * que o fala na frequência e confirma (`pedidoFalado`). Só então o controlador "ouviu": a linha do tempo
   * registra a fala e o tempo de resposta conta a partir dela. Antes, o log só tem uma nota de sistema (para o
   * instrutor). Atendido: ver `ConteudoPedido`. Evidência (FO-06), não critério.
   * Direto sem fixo no roteiro: o fixo nomeado depois do próximo na rota da aeronave (pula um); sem ele, o pedido
   * não acontece (nota de sistema).
   */
  private pedidosPiloto() {
    // desvio de nível não autorizado (FO-17): sem fala; nota só para o instrutor
    for (let k = this.desviosAgendados.length - 1; k >= 0; k--) {
      const d = this.desviosAgendados[k]; if (d.tS > this.tS) continue;
      this.desviosAgendados.splice(k, 1);
      const tr = this.trafegos.find(t => t.a.id === d.id); if (!tr) continue;
      const antes = Math.round(tr.a.altAlvoFt / 100);
      tr.nivelInstruido = d.nivelFt; instruirNivel(tr.a, d.nivelFt);
      tr.a.razaoVerticalFpm = razaoVerticalFpm(tr.perf, d.nivelFt > tr.a.altFt ? 'subida' : 'descida', tr.a.altFt, 'nominal');
      this.log.add(this.tS, 'sistema', `${d.id} deixou o FL${String(antes).padStart(3, '0')} sem autorização (desvio de nível, só o modo C mostra) — nota do instrutor`,
        { evidencia: 'desvio_nivel', id: d.id, nivelFt: d.nivelFt });
    }
    const ac = this.acomp!;
    for (let k = this.pedidosAgendados.length - 1; k >= 0; k--) {
      const ag = this.pedidosAgendados[k];
      if (ag.tS > this.tS) continue;
      this.pedidosAgendados.splice(k, 1);
      const tr = this.trafegos.find(t => t.a.id === ag.id); if (!tr) continue;
      const q = ag.p;
      let c: ConteudoPedido;
      if (q.tipo === 'desvio') c = { tipo: 'desvio', lado: q.lado, graus: q.graus };
      else if (q.tipo === 'descida') c = { tipo: 'descida' };
      else if (q.tipo === 'direto') {
        const fixo = q.fixo ?? tr.rota.slice(tr.i + 1).find(f => f.nome && !f.nome.startsWith('RW'))?.nome;
        if (!fixo) { this.log.add(this.tS, 'sistema', `Pedido de direto de ${ag.id} cancelado: sem fixo adiante na rota`, { id: ag.id }); continue; }
        c = { tipo: 'direto', fixo };
      } else c = { tipo: 'nivel', nivelFt: q.nivelFt };
      const p: PedidoPiloto = { ...c, n: ac.pedidos.length + 1, id: ag.id, motivo: q.motivo, pedidoS: this.tS, faladoS: null, falouPor: null, atendidoS: null, refFala: null };
      ac.pedidos.push(p);
      this.log.add(this.tS, 'sistema', `Pedido ${p.n} de ${ag.id} pronto para o pseudopiloto falar: ${descreverPedido(p)} — ${p.motivo}`,
        { evidencia: 'pedido_pronto', id: ag.id, pedido: p.n, tipo: p.tipo });
    }
  }

  /** Pedidos prontos que o pseudopiloto ainda não falou (aparecem na estação). */
  pedidosAFalar() { return this.acomp?.pedidos.filter(p => p.faladoS === null && this.trafegos.some(t => t.a.id === p.id)) ?? []; }

  /** O pseudopiloto falou o pedido `n` na frequência: registra a fala (é o que o controlador ouve). */
  pedidoFalado(n: number, por: string, texto: string): { ok: boolean; texto: string } {
    const p = this.acomp?.pedidos.find(q => q.n === n && q.faladoS === null);
    const tr = p && this.trafegos.find(t => t.a.id === p.id);
    if (!p || !tr) return { ok: false, texto: `pedido ${n}: não há pedido a falar` };
    p.faladoS = this.tS; p.falouPor = por;
    p.refFala = p.tipo === 'desvio' ? this.magnetico(tr.a.proa) : p.tipo === 'descida' ? tr.a.altFt : null;
    this.log.add(this.tS, 'coordenacao', `${p.id} (piloto, ${por}): ${texto}`,
      { evidencia: 'pedido_piloto', id: p.id, pedido: n, tipo: p.tipo, ...(p.tipo === 'nivel' ? { nivelFt: p.nivelFt } : {}), por });
    return { ok: true, texto: `${p.id}: pedido falado` };
  }

  /** Marca como atendidos os pedidos falados que esta instrução aceita atende (regra em `ConteudoPedido`). */
  private atenderPedidos(id: string, tipo: TipoInstrucao, valor: number | string | undefined, sentido?: 'D' | 'E') {
    for (const p of this.acomp?.pedidos ?? []) {
      if (p.id !== id || p.faladoS === null || p.atendidoS !== null) continue;
      let ok = false;
      if (p.tipo === 'nivel') ok = tipo === 'nivel' && valor === p.nivelFt;
      else if (p.tipo === 'descida') ok = tipo === 'nivel' && Number(valor) < (p.refFala ?? 0) - 50;
      else if (p.tipo === 'direto') ok = tipo === 'direto' && String(valor).toUpperCase() === p.fixo;
      else if (tipo === 'proa' && p.refFala !== null) {
        const d = ((Number(valor) - p.refFala + 540) % 360) - 180, lado = sentido ?? (d >= 0 ? 'D' : 'E');
        ok = lado === p.lado && Math.abs(d) >= p.graus / 2;
      }
      if (ok) p.atendidoS = this.tS;
    }
  }

  /** Acumula o acompanhamento do roteiro (1 s): distância voada, espera e menor separação. */
  private acompanhar() {
    const ac = this.acomp!;
    this.pedidosPiloto();
    for (const tr of this.trafegos) { const r = ac.aeronaves.get(tr.a.id); if (r) { r.voadaNm += tr.a.gsKt / 3600; if (tr.espera) r.esperaS++; } }
    for (let i = 0; i < this.trafegos.length; i++) for (let j = i + 1; j < this.trafegos.length; j++) {
      const p = this.trafegos[i].a, q = this.trafegos[j].a, v = Math.abs(p.altFt - q.altFt);
      if (v >= 1000) continue;
      const h = distancia(p.x, p.y, q.x, q.y);
      if (!ac.menorSep || h < ac.menorSep.horizNm) ac.menorSep = { a: p.id, b: q.id, horizNm: h, vertFt: v, tS: this.tS };
    }
  }

  /**
   * Marcação de conflito pelo aluno (FO-01): registra o par e a hora. A antecedência é calculada depois, contra
   * o primeiro alerta STCA do par (`assessment/metricas_roteiro.ts`).
   */
  marcarConflito(a: string, b: string, por: string): { ok: boolean; texto: string } {
    if (a === b || !this.trafegos.some(t => t.a.id === a) || !this.trafegos.some(t => t.a.id === b))
      return { ok: false, texto: `conflito ${a} × ${b}: indicativo inválido` };
    this.log.add(this.tS, 'coordenacao', `Conflito anunciado por ${por}: ${a} × ${b}`, { evidencia: 'marcacao_conflito', par: [a, b].sort().join('-'), por });
    return { ok: true, texto: `conflito ${a} × ${b} anunciado` };
  }

  /** Duração estimada da rota (s): TAS programada no nível de cada fixo, média por perna. */
  private duracao(tr: Trafego) {
    let t = 0, p: Ponto = tr.a, kt = tr.a.gsKt;
    for (let k = tr.i; k < tr.rota.length; k++) {
      const f = tr.rota[k], v = tasProgramadaKt(tr.perf, 'cruzeiro', f.altFt, f.kt);
      t += distancia(p.x, p.y, f.x, f.y) / ((kt + v) / 2) * 3600; p = f; kt = v;
    }
    return t;
  }

  /**
   * Distribuição pelos 4 órgãos (APP-SP, APP-RJ, ACC-BS, ACC-CW) com pesos relativos CGNA (`DISTRIBUICAO`);
   * nos APP, 58% chegadas, 25% partidas, 17% ponte aérea; nos ACC, sobrevoos. Cada fluxo é espalhado
   * uniformemente ao longo do seu ciclo (pré-rolagem = ordem/total × duração da rota), para a tela abrir
   * "em regime" e não com todas as aeronaves do fluxo empilhadas no ponto de entrada.
   */
  private popular() {
    const lotes = this.cfg.demanda ? this.lotesDemanda(this.cfg.demanda) : this.lotesPadrao();
    const total = new Map<string, number>(), ordem = new Map<string, number>();
    for (const l of lotes) total.set(l.fluxo, (total.get(l.fluxo) ?? 0) + 1);
    for (const l of lotes) {
      const tr = this.criar(l.gerar()), k = ordem.get(l.fluxo) ?? 0; ordem.set(l.fluxo, k + 1);
      const T = this.duracao(tr);
      const pre = l.fluxo.startsWith('sobrevoo') ? Math.floor(this.rnd() * T) : Math.floor((k / total.get(l.fluxo)!) * T * 0.95 + this.rnd() * 20);
      for (let s = 0; s < pre && !this.terminou(tr); s++) this.guiar(tr, 1);
      if (this.terminou(tr)) Object.assign(tr, this.criar(this.regerar(tr)));
      this.trafegos.push(tr);
    }
    this.atualizarDonos(false);
    // após a pré-rolagem: cada aeronave começa sob controle e na frequência do setor onde está
    for (const tr of this.trafegos) tr.ho = novoRegistro(tr.dono ?? EXTERNO);
    this.varrer();
  }

  /**
   * Lotes padrão pelos 4 órgãos (DISTRIBUICAO): n repartido por APP-SP, APP-RJ, ACC-BS e ACC-CW. Em cada APP,
   * chegadas, partidas (aeródromos do órgão em rodízio) e ponte aérea chegando ao órgão (`mistura_app`); em cada
   * ACC, sobrevoos pelos setores do órgão (`novoSobrevooOrgao`).
   */
  private lotesPadrao() {
    const por = repartir(this.cfg.n, DISTRIBUICAO.pesos), m = DISTRIBUICAO.mistura_app;
    const lotes: { gerar: () => Base; fluxo: string }[] = [];
    for (const [org, n] of Object.entries(por)) {
      const aeros = (DISTRIBUICAO.aerodromos[org] ?? []).filter(ic => ic in PISTAS_EM_USO);
      if (!aeros.length) { for (let k = 0; k < n; k++) lotes.push({ gerar: () => this.novoSobrevooOrgao(org), fluxo: `sobrevoo-${org}` }); continue; }
      const q = repartir(n, { chegada: m.chegada, partida: m.partida, ponte: m.ponte });
      for (let k = 0; k < q.chegada; k++) { const ic = aeros[k % aeros.length]; lotes.push({ gerar: () => this.novaChegada(ic), fluxo: ic }); }
      for (let k = 0; k < q.partida; k++) { const ic = aeros[k % aeros.length]; lotes.push({ gerar: () => this.novaPartida(ic), fluxo: `dep-${ic}` }); }
      // ponte chegando ao órgão: APP-SP recebe RJ→SP; APP-RJ recebe SP→RJ
      const deSP = org === 'APP-RJ';
      for (let k = 0; k < q.ponte; k++) lotes.push({ gerar: () => this.novaPonte(deSP), fluxo: deSP ? 'SP-RJ' : 'RJ-SP' });
    }
    return lotes;
  }

  /** Tempo médio de rota de um fluxo (3 amostras), sem gastar indicativo nem código SSR. */
  private duracaoMedia(gerar: () => Base) {
    const seq = this.seq, ssr = this.seqSsr; let t = 0;
    for (let k = 0; k < 3; k++) t += this.duracao(this.criar(gerar()));
    this.seq = seq; this.seqSsr = ssr;
    return t / 3;
  }

  /** Lotes pelo perfil de demanda: simultâneas = taxa × tempo na rota (Lei de Little, `simultaneas`). */
  private lotesDemanda(d: PerfilDemanda) {
    const lotes: { gerar: () => Base; fluxo: string }[] = [], resumo: string[] = [];
    for (const [ic, h] of Object.entries(d.chegadasH)) {
      if (!(ic in PISTAS_EM_USO)) continue;
      const n = simultaneas(h, this.duracaoMedia(() => this.novaChegada(ic)));
      for (let k = 0; k < n; k++) lotes.push({ gerar: () => this.novaChegada(ic), fluxo: ic });
      resumo.push(`${ic} ${h}/h→${n}`);
    }
    for (const [ic, h] of Object.entries(d.partidasH)) {
      if (!(ic in PISTAS_EM_USO)) continue;
      const n = simultaneas(h, this.duracaoMedia(() => this.novaPartida(ic)));
      for (let k = 0; k < n; k++) lotes.push({ gerar: () => this.novaPartida(ic), fluxo: `dep-${ic}` });
      resumo.push(`dep ${ic} ${h}/h→${n}`);
    }
    for (const [par, h] of Object.entries(d.ponteH)) {
      const sp = par.startsWith('SBSP'), n = simultaneas(h, this.duracaoMedia(() => this.novaPonte(sp)));
      for (let k = 0; k < n; k++) lotes.push({ gerar: () => this.novaPonte(sp), fluxo: sp ? 'SP-RJ' : 'RJ-SP' });
      resumo.push(`ponte ${par} ${h}/h→${n}`);
    }
    const nSo = Math.round(this.cfg.n * 0.4);
    // sobrevoos repartidos entre ACC-BS e ACC-CW pelos pesos do CGNA
    for (const [org, q] of Object.entries(repartir(nSo, { 'ACC-BS': DISTRIBUICAO.pesos['ACC-BS'], 'ACC-CW': DISTRIBUICAO.pesos['ACC-CW'] })))
      for (let k = 0; k < q; k++) lotes.push({ gerar: () => this.novoSobrevooOrgao(org), fluxo: `sobrevoo-${org}` });
    this.log.add(0, 'sistema', `Demanda importada (${d.fonte || 'arquivo'}; densidade e mistura, indicativos fictícios): ${resumo.join(', ')}; sobrevoos ${nSo} (40% de n, não derivados do arquivo)`);
    return lotes;
  }

  private regerar(tr: Trafego): Base {
    if (tr.fluxo === 'chegada') return this.novaChegada(tr.destino!);
    if (tr.fluxo === 'partida') return this.novaPartida(tr.origem!);
    if (tr.fluxo === 'ponte') return this.novaPonte(tr.destino === 'SBRJ');
    return tr.alvo ? this.novoSobrevooOrgao(tr.alvo) : this.novoSobrevoo();
  }

  private terminou(tr: Trafego) { return tr.i >= tr.rota.length; }

  /** Situação da chegada no Point Merge (null = não é chegada com PMS). */
  situacaoPms(tr: Trafego): SituacaoPms | null {
    const g = GEOMETRIA_PMS, iM = tr.rota.findIndex(f => f.nome === g.merge.nome);
    if (iM < 0 || tr.destino !== PMS_AERODROMO) return null;
    const d = distanciaAoMerge(tr.a.x, tr.a.y, g);
    const auto = this.automatico(tr.dono ?? '');
    if (tr.i > iM) return { id: tr.a.id, estado: 'passou', distMergeNm: -d, entrouS: tr.pmsEntrouS ?? this.tS, automatico: auto };
    if (tr.manual || tr.espera) return { id: tr.a.id, estado: 'fora', distMergeNm: d, entrouS: tr.pmsEntrouS ?? this.tS, automatico: auto };
    if (tr.i === iM) return { id: tr.a.id, estado: 'direto', distMergeNm: d, entrouS: tr.pmsEntrouS ?? this.tS, automatico: auto };
    const naPerna = tr.i > 0 && NOMES_PERNA_PMS.has(tr.rota[tr.i - 1]?.nome ?? '');
    if (naPerna && tr.pmsEntrouS === undefined) tr.pmsEntrouS = this.tS;
    return { id: tr.a.id, estado: naPerna ? 'perna' : 'fora', distMergeNm: d, entrouS: tr.pmsEntrouS ?? this.tS, automatico: auto };
  }

  /** Sequenciador automático do Point Merge para os setores sem humano (core/pms.ts). Um "direto" por passo. */
  private sequenciarPms() {
    const sit = this.trafegos.map(t => this.situacaoPms(t)).filter((s): s is SituacaoPms => s !== null);
    const id = proximaAutorizacao(sit, PMS_PADRAO); if (!id) return;
    const tr = this.trafegos.find(t => t.a.id === id)!;
    tr.i = tr.rota.findIndex(f => f.nome === GEOMETRIA_PMS.merge.nome);
  }

  /** Fase de voo pelo alvo vertical e pela perna (última perna de chegada = aproximação). */
  private faseVoo(tr: Trafego): FaseVoo {
    const a = tr.a;
    if (!tr.manual && !tr.espera && tr.thr && tr.i === tr.rota.length - 1) return 'aproximacao';
    return a.altAlvoFt > a.altFt + 50 ? 'subida' : a.altAlvoFt < a.altFt - 50 ? 'descida' : 'cruzeiro';
  }

  /**
   * Guia e avança 1 passo. Lateral: espera, rota (direto ao próximo fixo) ou proa instruída (manual).
   * Vertical: nível instruído, se houver; senão o do fixo. Velocidade: a instruída é ALVO (IAS/CAS ou
   * Mach); sem ela, o programa do tipo limitado pela restrição do fixo ou pela velocidade de espera.
   */
  private guiar(tr: Trafego, dt: number) {
    const a = tr.a, perf = tr.perf;
    let limite: number | undefined, limiteMach: number | undefined;
    if (tr.espera) {
      const p = parametrosEspera(a.altFt); limite = p.casKt; limiteMach = p.mach;
      this.guiarEspera(tr, dt, p.pernaS);
      if (tr.nivelInstruido !== undefined) a.altAlvoFt = tr.nivelInstruido;
      if (Math.abs(a.altAlvoFt - a.altFt) > 1) a.razaoVerticalFpm = razaoVerticalFpm(perf, a.altAlvoFt > a.altFt ? 'subida' : 'descida', a.altFt, 'nominal');
    } else if (!tr.manual && tr.i < tr.rota.length) {
      const f = tr.rota[tr.i], d = distancia(a.x, a.y, f.x, f.y);
      if (d < Math.max(1, (a.gsKt / 3600) * dt * 1.5)) { tr.i++; if (tr.i >= tr.rota.length) return; }
      const g = tr.rota[tr.i], dg = distancia(a.x, a.y, g.x, g.y);
      a.proaAlvo = norm360(rumo(a.x, a.y, g.x, g.y)); a.sentidoCurva = undefined;
      if (g.kt !== undefined) limite = g.kt;
      if (tr.nivelInstruido !== undefined) {
        a.altAlvoFt = tr.nivelInstruido;
        if (Math.abs(a.altAlvoFt - a.altFt) > 1) a.razaoVerticalFpm = razaoVerticalFpm(perf, a.altAlvoFt > a.altFt ? 'subida' : 'descida', a.altFt, 'nominal');
      } else {
        a.altAlvoFt = g.altFt;
        // razão para chegar no nível do fixo junto com ele: mín. 300 ft/min, máx. o extremo do perfil na faixa
        if (Math.abs(g.altFt - a.altFt) > 1) {
          const sentido = g.altFt > a.altFt ? 'subida' : 'descida';
          const tMin = dg / Math.max(a.gsKt, 60) * 60;
          a.razaoVerticalFpm = Math.min(razaoVerticalFpm(perf, sentido, a.altFt, 'max'), Math.max(300, Math.abs(g.altFt - a.altFt) / Math.max(tMin, 0.1)));
        }
      }
      a.cfl = Math.round(a.altAlvoFt / 100);
    } else if (Math.abs(a.altAlvoFt - a.altFt) > 1) {
      a.razaoVerticalFpm = razaoVerticalFpm(perf, a.altAlvoFt > a.altFt ? 'subida' : 'descida', a.altFt, 'nominal');
    }
    // RA do TCAS: depois da reação, o piloto segue o RA (prevalece sobre a autorização do controle)
    if (tr.ra && tr.ra.fimS === null && this.tS - tr.ra.desdeS >= PARAM_RA.reacaoS) {
      a.altAlvoFt = Math.max(1500, a.altFt + (tr.ra.sentido === 'SUBIR' ? 5000 : -5000)); a.razaoVerticalFpm = PARAM_RA.razaoFpm;
    }
    // velocidade → TAS na altitude atual → GS com o vento ao longo da proa
    let tas = tr.velInstruida ? tasInstruidaKt(tr.velInstruida, a.altFt) : tasProgramadaKt(perf, this.faseVoo(tr), a.altFt, limite);
    if (!tr.velInstruida && limiteMach !== undefined) tas = Math.min(tas, machParaTasKt(limiteMach, a.altFt));
    a.gsAlvoKt = Math.max(60, tas + componenteCauda(this.cfg.vento, a.proa));
    a.razaoCurvaGrausS = this.cfg.curva === 'padrao' ? razaoCurvaPadrao(a.altFt) : razaoCurva(tas);
    passo(a, dt);
    // manual: sai da área (> 260 NM do centro) → termina
    if (tr.manual && Math.hypot(a.x, a.y) > 260) tr.i = tr.rota.length;
  }

  /** Máquina de estados da espera (ver `Espera`). Curvas sempre à direita. */
  private guiarEspera(tr: Trafego, dt: number, pernaS: number) {
    const a = tr.a, e = tr.espera!;
    const chegou = (proa: number) => Math.abs(((a.proa - proa + 540) % 360) - 180) < 1;
    if (e.fase === 'indo') {
      a.proaAlvo = norm360(rumo(a.x, a.y, e.x, e.y)); a.sentidoCurva = undefined;
      if (distancia(a.x, a.y, e.x, e.y) < Math.max(0.5, (a.gsKt / 3600) * dt * 1.5)) {
        e.fase = 'curvaSaida'; instruirProa(a, norm360(e.aproximacao + 180), 'D');
      }
    } else if (e.fase === 'curvaSaida') {
      if (chegou(a.proaAlvo)) { e.fase = 'afastamento'; e.decorridoS = 0; }
    } else if (e.fase === 'afastamento') {
      e.decorridoS += dt;
      if (e.decorridoS >= pernaS) { e.fase = 'curvaVolta'; instruirProa(a, e.aproximacao, 'D'); }
    } else if (chegou(a.proaAlvo)) { e.fase = 'indo'; e.voltas++; }
  }

  // --- donos, alertas, varredura ---
  private atualizarDonos(registrar = true) {
    for (const tr of this.trafegos) {
      const s = this.dono(tr.a.x, tr.a.y, tr.a.altFt);
      const novo = s?.orgao ?? null;
      if (registrar && novo !== tr.dono && tr.dono && novo)
        this.log.add(this.tS, 'transferencia', `${tr.a.id}: ${tr.dono} → ${novo} (${s!.volume}, ${Math.round(tr.a.altFt / 100).toString().padStart(3, '0')})`,
          { id: tr.a.id, de: tr.dono, para: novo });
      if (registrar && novo !== tr.dono && (novo ?? EXTERNO) !== tr.ho.controle)
        this.log.add(this.tS, 'handoff', `${tr.a.id}: entrou em ${novo ?? 'área externa'} sem handoff aceito (controle com ${tr.ho.controle})`,
          { id: tr.a.id, evidencia: 'limite_sem_handoff', setor: novo ?? EXTERNO, controle: tr.ho.controle });
      tr.dono = novo; tr.volume = s?.volume ?? null;
    }
  }

  private alertas() {
    const donoDe = new Map(this.trafegos.map(t => [t.a.id, t.dono] as const));
    const emAPP = (a: Aeronave) => (donoDe.get(a.id) ?? '').startsWith('APP');
    this.alertasSTCA = stca(this.trafegos.map(t => t.a), (p, q) => (emAPP(p) || emAPP(q) ? STCA_TMA : STCA_ROTA));
    const chegadas = this.trafegos.filter(t => t.thr && t.i >= t.rota.length - 3 && !t.manual)
      .map(t => ({ a: t.a, grupoPista: `${t.destino} ${t.pista}`, distThrNm: distancia(t.a.x, t.a.y, t.thr!.x, t.thr!.y) }))
      .filter(c => c.distThrNm <= 20);
    this.alertasEsteira = esteira(chegadas, STCA_TMA.minHorizNm);
    const f1 = (n: number) => n.toFixed(1).replace('.', ',');
    this.log.alertas(this.tS, 'stca', new Map(this.alertasSTCA.map(x => [`stca:${[x.a, x.b].sort().join('-')}:${x.nivel}`,
      `STCA ${x.nivel === 'perda' ? 'PERDA' : `previsto em ${Math.round(x.emS)} s`}: ${x.a} × ${x.b} (${f1(x.horizNm)} NM, ${Math.round(x.vertFt)} ft)`])));
    this.log.alertas(this.tS, 'esteira', new Map(this.alertasEsteira.map(x => [`esteira:${x.lider}-${x.seguidor}`,
      `Esteira ${x.grupoPista}: ${x.lider} → ${x.seguidor} ${f1(x.espacamentoNm)} NM (exigido ${f1(x.exigidoNm)})`])));
    this.acas(donoDe, emAPP);
  }

  /**
   * ACAS e ocorrências (core/acas.ts). Altura para o nível de sensibilidade: sobre o aeródromo mais próximo.
   * Fraseologia do piloto: MCA 100-16/2025 art. 69 ("TCAS RA") e art. 72 ("livre de conflito") — conferir.
   */
  private acas(donoDe: Map<string, string | null>, emAPP: (a: Aeronave) => boolean) {
    const altura = (a: Aeronave) => { let e = 0, dm = Infinity; for (const p of ELEV_AERO) { const d = distancia(a.x, a.y, p.x, p.y); if (d < dm) { dm = d; e = p.elev; } } return a.altFt - e; };
    const antes = new Set(this.avisosAcas.filter(v => v.aviso === 'RA').map(v => v.proprio));
    const ativos = new Set(this.avisosAcas.filter(v => v.aviso === 'RA').map(v => `${v.proprio}>${v.intruso}`));
    this.avisosAcas = avisosAcas(this.trafegos.map(t => t.a), altura, (p, q) => ativos.has(`${p}>${q}`));
    const resposta = !!this.cfg.roteiro?.respostaRa, trPor = new Map(this.trafegos.map(t => [t.a.id, t] as const));
    if (resposta) for (const v of this.avisosAcas) {   // sentido mantido desde o início (sem reversão)
      const r = trPor.get(v.proprio)?.ra; if (v.aviso === 'RA' && r && r.fimS === null) v.sentido = r.sentido;
    }
    const agora = new Set(this.avisosAcas.filter(v => v.aviso === 'RA').map(v => v.proprio));
    for (const v of this.avisosAcas) if (v.aviso === 'RA' && !antes.has(v.proprio))
      this.log.add(this.tS, 'ocorrencia', `${v.proprio}: TCAS RA (${v.sentido === 'SUBIR' ? 'subir' : 'descer'}) — intruso ${v.intruso}, ${v.rNm.toFixed(1).replace('.', ',')} NM, ${Math.round(Math.abs(v.dhFt))} ft`, { id: v.proprio, ra: v.sentido });
    for (const id of antes) if (!agora.has(id) && this.trafegos.some(t => t.a.id === id))
      this.log.add(this.tS, 'ocorrencia', `${id}: livre de conflito (fim do RA)`, { id });
    if (resposta) this.respostaRa(trPor, agora);
    const porId = new Map(this.trafegos.map(t => [t.a.id, t.a] as const));
    const perdas = this.alertasSTCA.filter(x => x.nivel === 'perda').map(x => {
      const p = porId.get(x.a), q = porId.get(x.b);
      return { a: x.a, b: x.b, hNm: x.horizNm, vFt: x.vertFt, minNm: (p && emAPP(p)) || (q && emAPP(q)) ? STCA_TMA.minHorizNm : STCA_ROTA.minHorizNm };
    });
    const { abertas, fechadas } = this.ocorrencias.passo(this.tS, this.avisosAcas, perdas, (a, b) => {
      const p = porId.get(a), q = porId.get(b);
      return p && q ? { hNm: distancia(p.x, p.y, q.x, q.y), vFt: Math.abs(p.altFt - q.altFt), minNm: emAPP(p) || emAPP(q) ? STCA_TMA.minHorizNm : STCA_ROTA.minHorizNm } : null;
    }, id => donoDe.get(id) ?? '', this.cfg.operador);
    for (const o of abertas) this.log.add(this.tS, 'ocorrencia', `${o.id} aberta: ${o.par.join(' × ')}${o.aviso ? ` (${o.aviso})` : ' (perda de separação)'} — gravação radar preservada`, { ocorrencia: o.id });
    for (const o of fechadas) this.log.add(this.tS, 'ocorrencia',
      `${o.id} encerrada: ${o.par.join(' × ')}, ${o.aviso ?? 'sem TA/RA'}, menor ${o.menor.hNm.toFixed(2).replace('.', ',')} NM / ${Math.round(o.menor.vFt)} ft — classificação preliminar: ${o.classificacao}; revisualização pronta (${o.quadros?.length ?? 0} varreduras)`,
      { ocorrencia: o.id, classificacao: o.classificacao });
  }

  /** Roteiros com `respostaRa`: início da manobra, relato do piloto, fim do RA e retorno ao nível autorizado. */
  private respostaRa(trPor: Map<string, Trafego>, agora: Set<string>) {
    const fl = (ft: number) => `FL${String(Math.round(ft / 100)).padStart(3, '0')}`;
    for (const v of this.avisosAcas) {
      const tr = trPor.get(v.proprio);
      if (v.aviso !== 'RA' || !tr || (tr.ra && tr.ra.fimS === null)) continue;
      tr.ra = { sentido: v.sentido!, intruso: v.intruso, desdeS: this.tS, relatoS: null, fimS: null, nivelRetorno: tr.nivelInstruido ?? tr.a.altAlvoFt };
    }
    for (const tr of this.trafegos) {
      const r = tr.ra, a = tr.a; if (!r) continue;
      if (r.relatoS === null && this.tS - r.desdeS >= PARAM_RA.relatoS) {
        r.relatoS = this.tS;
        this.log.add(this.tS, 'ocorrencia', `${a.id} (piloto): TCAS RA`, { id: a.id, evidencia: 'relato_ra', intruso: r.intruso });
      }
      if (r.fimS === null && !agora.has(a.id)) {
        r.fimS = this.tS; a.altAlvoFt = tr.nivelInstruido ?? r.nivelRetorno;
        a.razaoVerticalFpm = razaoVerticalFpm(tr.perf, a.altAlvoFt > a.altFt ? 'subida' : 'descida', a.altFt, 'nominal');
        if (r.relatoS === null) { r.relatoS = this.tS; this.log.add(this.tS, 'ocorrencia', `${a.id} (piloto): TCAS RA`, { id: a.id, evidencia: 'relato_ra', intruso: r.intruso }); }
        this.log.add(this.tS, 'ocorrencia', `${a.id} (piloto): livre de conflito, retornando ${fl(a.altAlvoFt)}`, { id: a.id, evidencia: 'livre_conflito' });
      } else if (r.fimS !== null) {
        if (Math.abs(a.altFt - a.altAlvoFt) < 50) {
          this.log.add(this.tS, 'ocorrencia', `${a.id} (piloto): livre de conflito, ${fl(a.altAlvoFt)} reassumido`, { id: a.id, evidencia: 'nivel_reassumido' });
          tr.ra = undefined;
        } else if (this.tS - r.fimS > PARAM_RA.retornoMaxS) tr.ra = undefined;
      }
    }
  }

  private varrer() {
    this.ocorrencias.gravar(this.tS, this.trafegos.map(tr => [tr.a.id, +tr.a.x.toFixed(2), +tr.a.y.toFixed(2), Math.round(tr.a.altFt), Math.round(tr.a.gsKt), Math.round(tr.a.proa), tr.dono ?? '', 'R'] as PloteGravado));
    for (const tr of this.trafegos) {
      const a = tr.a, h = this.plotes.get(a.id) ?? [];
      h.push({ x: a.x, y: a.y, altFt: a.altFt, gsKt: a.gsKt, proa: a.proa, vsFpm: a.altAlvoFt === a.altFt ? 0 : Math.sign(a.altAlvoFt - a.altFt) * a.razaoVerticalFpm });
      if (h.length > 6) h.shift();   // 5 plotes de rastro + o atual
      this.plotes.set(a.id, h);
      tr.proximo = this.preverProximo(tr);
    }
    this.proxVarredura = this.tS + this.cfg.periodoVarreduraS;
  }

  /** Um passo de 1 s do motor (cinemática → donos/transferências → alertas → varredura quando vence). */
  passo1s() {
    this.tS += 1;
    for (const tr of this.trafegos) this.guiar(tr, 1);
    if (this.cfg.pms) this.sequenciarPms();
    if (this.acomp) {
      this.acompanhar();
      for (let k = this.trafegos.length - 1; k >= 0; k--) {
        const tr = this.trafegos[k];
        if (!this.terminou(tr)) continue;
        const r = this.acomp.aeronaves.get(tr.a.id);
        if (r) { r.saiuS = this.tS; r.manualAoSair = tr.manual; }
        if (tr.thr && !tr.manual) this.acomp.pousos.push({ id: tr.a.id, tS: this.tS, esteira: tr.a.esteira, grupo: `${tr.destino} ${tr.pista}`, gsKt: tr.a.gsKt });
        this.plotes.delete(tr.a.id); this.trafegos.splice(k, 1);
        this.log.add(this.tS, 'sistema', `${tr.a.id} saiu do cenário${tr.thr && !tr.manual ? ` (pouso ${tr.destino} ${tr.pista})` : ''}`, { id: tr.a.id });
      }
      this.entrarAgendados();
    } else for (let k = 0; k < this.trafegos.length; k++) {
      const tr = this.trafegos[k];
      if (this.terminou(tr)) { this.plotes.delete(tr.a.id); this.trafegos[k] = this.criar(this.regerar(tr)); }
    }
    this.atualizarDonos();
    this.handoffAutomatico();
    this.alertas();
    if (this.tS >= this.proxVarredura) this.varrer();
  }

  // --- handoff e transferência de comunicações ---
  /** O setor age sozinho? (todos menos o console do operador). */
  /**
   * Setor automático = sem humano. Com várias telas de setor (core/espelho.ts), os consoles humanos são a lista
   * `consolesHumanos` (igual em todas as abas); sem ela, só o console desta tela (`operador`).
   */
  private automatico(orgao: string) { return !this.consolesHumanosLista().some(c => setoresDoConsole(c).includes(orgao)); }
  /** Durante a passagem interna (setores do mesmo console), o registro marca `interno` e conta como automático. */
  private passagemInterna = false;
  /** Consoles com humano (cada um pode agrupar setores). */
  private consolesHumanosLista(): string[] { return this.cfg.consolesHumanos ?? (this.cfg.operador ? [this.cfg.operador] : []); }
  /** Os dois setores estão agrupados no mesmo console humano? (passagem interna, sem handoff à mão) */
  mesmoConsole(a: string, b: string) { return a !== b && this.consolesHumanosLista().some(c => { const ss = setoresDoConsole(c); return ss.includes(a) && ss.includes(b); }); }

  /**
   * Posição prevista daqui a `t` s: pela rota (fixo a fixo, altitude interpolada até o nível do fixo) ou,
   * sob vetoração, em linha reta na proa atual com a razão vertical atual. GS constante (aproximação).
   */
  private prever(tr: Trafego, t: number): { x: number; y: number; alt: number } { return this.preverOuFim(tr, t, false)!; }
  /**
   * Dono previsto (setor) de cada aeronave, minuto a minuto, pela posição prevista; null fora de setor ou depois do fim
   * da rota (pouso ou saída do cenário). Base da previsão de carga e das entradas e saídas de cada console.
   */
  previsaoDonos(passos: number, passoS = 60): Map<string, (string | null)[]> {
    const m = new Map<string, (string | null)[]>();
    for (const tr of this.trafegos) {
      const v = new Array<string | null>(passos).fill(null);
      for (let k = 1; k <= passos; k++) {
        const p = this.preverOuFim(tr, k * passoS, true); if (!p) break;
        v[k - 1] = this.dono(p.x, p.y, p.alt)?.orgao ?? null;
      }
      m.set(tr.a.id, v);
    }
    return m;
  }
  /**
   * Carga prevista por setor (posição supervisor, core/supervisor.ts): para cada minuto k = 1..passos, quantas
   * aeronaves estarão em cada setor, pela posição prevista (rota ou proa, como no handoff). Só as aeronaves já no
   * cenário: as que ainda vão entrar não contam (limite da F1). Quem termina a rota antes (pousou, saiu) sai da conta.
   */
  previsaoSetores(passos: number, passoS = 60, donos = this.previsaoDonos(passos, passoS)): Map<string, number[]> {
    const m = new Map<string, number[]>();
    for (const v of donos.values()) v.forEach((o, k) => {
      if (!o) return;
      const c = m.get(o) ?? new Array<number>(passos).fill(0); c[k]++; m.set(o, c);
    });
    return m;
  }
  /** Como `prever`; com `fimNulo`, null se a rota termina antes de t (pouso ou saída do cenário). */
  private preverOuFim(tr: Trafego, t: number, fimNulo: boolean): { x: number; y: number; alt: number } | null {
    const a = tr.a; let resto = a.gsKt / 3600 * t;
    if (tr.manual || tr.i >= tr.rota.length) {
      const dh = a.altAlvoFt - a.altFt, mh = a.razaoVerticalFpm / 60 * t;
      return { x: a.x + resto * Math.sin(rad(a.proa)), y: a.y + resto * Math.cos(rad(a.proa)), alt: a.altFt + Math.sign(dh) * Math.min(Math.abs(dh), mh) };
    }
    let x = a.x, y = a.y, alt = a.altFt;
    for (let k = tr.i; k < tr.rota.length; k++) {
      const f = tr.rota[k], d = distancia(x, y, f.x, f.y);
      if (d >= resto) { const q = d > 0 ? resto / d : 0; return { x: x + (f.x - x) * q, y: y + (f.y - y) * q, alt: alt + (f.altFt - alt) * q }; }
      resto -= d; x = f.x; y = f.y; alt = f.altFt;
    }
    return fimNulo ? null : { x, y, alt };
  }

  /** Próximo órgão: o setor geométrico atual, se ainda não tem o controle; senão o primeiro diferente na previsão. */
  private preverProximo(tr: Trafego): { orgao: string; emS: number } | null {
    const atual = tr.dono ?? EXTERNO;
    if (atual !== tr.ho.controle) return { orgao: atual, emS: 0 };
    // chegada na última perna: APP → TWR a twrNm da cabeceira
    if (tr.thr && tr.destino && tr.i === tr.rota.length - 1 && !tr.manual) {
      const d = distancia(tr.a.x, tr.a.y, tr.thr.x, tr.thr.y) - this.cfg.handoff.twrNm;
      return { orgao: `TWR-${tr.destino}`, emS: Math.max(0, d / Math.max(tr.a.gsKt, 60) * 3600) };
    }
    const lim = this.cfg.handoff.antecedenciaS + 60;
    for (let t = 15; t <= lim; t += 15) {
      const p = this.prever(tr, t), o = this.dono(p.x, p.y, p.alt)?.orgao ?? EXTERNO;
      if (o !== atual) return { orgao: o, emS: t };
    }
    return null;
  }

  /** Executa uma ação de handoff e registra (com sucesso ou recusa) na linha do tempo. */
  handoff(id: string, acao: AcaoHandoff, por: string, para?: string): boolean {
    const tr = this.trafegos.find(t => t.a.id === id); if (!tr) return false;
    // console agrupado: age o setor do agrupamento envolvido na ação
    const ss = setoresDoConsole(por);
    if (ss.length > 1) {
      const h = tr.ho, alvo = acao === 'aceitar' || acao === 'recusar' ? h.oferta?.para : acao === 'transferirCom' ? h.aceito?.de : acao === 'retomar' ? h.oferta?.de : h.controle;
      por = alvo && ss.includes(alvo) ? alvo : ss[0];
    }
    const r = aplicar(tr.ho, acao, por, this.tS, para);
    // na transferência de comunicação, a frequência do novo setor (fictícia) — é o que o controlador fala
    const freq = r.ok && acao === 'transferirCom' ? frequencia(tr.ho.comunicacao) : null;
    this.log.add(this.tS, 'handoff', `${id}: ${r.ok ? r.texto : `${acao} recusado — ${r.texto}`}${freq ? ` (${freq})` : ''}`,
      { id, acao, por, para: para ?? null, ok: r.ok, automatico: this.automatico(por) || this.passagemInterna, interno: this.passagemInterna });
    return r.ok;
  }

  /** Estado da aeronave vista pelo setor (para a caixa na tela e o painel). */
  estadoHandoff(id: string, setor: string): EstadoSetor | null {
    const tr = this.trafegos.find(t => t.a.id === id); if (!tr) return null;
    const ss = setoresDoConsole(setor);
    if (ss.length <= 1) return estadoPara(tr.ho, setor, tr.proximo?.orgao);
    // console agrupado: o estado mais urgente entre os setores (passagens internas não contam como pendência)
    const ORDEM: EstadoSetor[] = ['pendenteEntrada', 'transferido', 'pendenteSaida', 'assumido', 'comTransferida', 'notificado', 'naoConcernido'];
    const ests = ss.map(s => estadoPara(tr.ho, s, tr.proximo && ss.includes(tr.proximo.orgao) && ss.includes(tr.ho.controle) ? null : tr.proximo?.orgao));
    return ORDEM.find(e => ests.includes(e)) ?? 'naoConcernido';
  }

  /** Setores automáticos oferecem, aceitam e transferem a comunicação; o console do operador só à mão. */
  private handoffAutomatico() {
    const H = this.cfg.handoff;
    for (const tr of this.trafegos) {
      const r = tr.ho, px = tr.proximo;
      // passagem interna entre setores do mesmo console humano: automática ao cruzar o limite (sem trabalho à mão)
      if (!r.oferta && !r.aceito && px && px.emS === 0 && this.mesmoConsole(r.controle, px.orgao)) {
        const de = r.controle; this.passagemInterna = true;
        if (this.handoff(tr.a.id, 'oferecer', de, px.orgao) && this.handoff(tr.a.id, 'aceitar', px.orgao)) this.handoff(tr.a.id, 'transferirCom', de);
        this.passagemInterna = false;
        continue;
      }
      if (r.oferta) {
        // setor automático retoma a oferta se a previsão mudou (aeronave vetorada para outro setor)
        if (this.automatico(r.oferta.de) && px?.orgao !== r.oferta.para && this.tS - r.oferta.tS > 30) this.handoff(tr.a.id, 'retomar', r.oferta.de);
        else if (this.automatico(r.oferta.para) && this.tS - r.oferta.tS >= H.aceiteAutoS) this.handoff(tr.a.id, 'aceitar', r.oferta.para);
      } else if (r.aceito) {
        if (this.automatico(r.aceito.de) && this.tS - r.aceito.tS >= H.tocAutoS) this.handoff(tr.a.id, 'transferirCom', r.aceito.de);
      } else if (px && px.orgao !== r.controle && px.emS <= H.antecedenciaS && this.automatico(r.controle)) {
        this.handoff(tr.a.id, 'oferecer', r.controle, px.orgao);
      }
    }
  }

  /** Velocidades da aeronave para o painel: TAS (sem vento), CAS e Mach. */
  velocidades(id: string): { tasKt: number; casKt: number; mach: number } | null {
    const tr = this.trafegos.find(t => t.a.id === id); if (!tr) return null;
    const tas = tr.a.gsKt - componenteCauda(this.cfg.vento, tr.a.proa);
    return { tasKt: tas, casKt: tasParaCasKt(tas, tr.a.altFt), mach: tasKtParaMach(tas, tr.a.altFt) };
  }

  // --- instruções (vão para a linha do tempo com autor e dados) ---
  /**
   * Executa uma instrução ou registro de plano de voo. `por` é o autor (console, pseudopiloto, instrutor).
   * Recusas (fixo inexistente, código reservado, pista inexistente) não mudam nada e também são registradas.
   *  - proa (graus, sentido D/E opcional): vetoração — sai da rota e da espera;
   *  - nivel (ft): não tira da rota; limitado ao teto do tipo;
   *  - velocidade (kt IAS/CAS) / mach (ex.: 0.78): ALVO, limitado a VMO/MMO e à aproximação do tipo;
   *  - direto (nome do fixo): fixo da própria rota → pula para ele; outro fixo nomeado → entra antes do próximo;
   *  - espera (nome do fixo): espera à direita no fixo, aproximação no rumo atual até ele;
   *  - rota: volta ao plano automático (rota, níveis dos fixos e programa de velocidade);
   *  - ssr (4 dígitos octais), xfl (ft; coordenado com o próximo setor), pista (só chegadas), frequencia (só registro).
   */
  instruir(id: string, tipo: TipoInstrucao, valor?: number | string, sentido?: 'D' | 'E', por = 'console'): { ok: boolean; texto: string } {
    const tr = this.trafegos.find(t => t.a.id === id);
    if (!tr) return { ok: false, texto: `${id}: aeronave não encontrada` };
    const a = tr.a, fl = (n: number) => String(Math.round(n / 100)).padStart(3, '0');
    const fim = (ok: boolean, txt: string, cat: 'instrucao' | 'coordenacao' = 'instrucao') => {
      const texto = `${id}: ${ok ? txt : `recusado — ${txt}`}`;
      if (ok) this.atenderPedidos(id, tipo, valor, sentido);
      this.log.add(this.tS, cat, texto, { id, tipo, valor: valor ?? null, por, ok });
      return { ok, texto };
    };
    if (tr.ra && tr.ra.fimS === null && (tipo === 'nivel' || tipo === 'proa' || tipo === 'rota' || tipo === 'direto')) {
      // MCA 100-16 art. 71 / Doc 4444 15.7.3.2: o piloto não cumpre instrução contrária ao RA e informa
      this.log.add(this.tS, 'ocorrencia', `${id} (piloto): impossibilitado, aviso de resolução`, { id, evidencia: 'instrucao_durante_ra', tipo, por });
      return fim(false, 'impossibilitado, aviso de resolução (TCAS RA em curso)');
    }
    switch (tipo) {
      case 'rota':
        tr.manual = false; tr.espera = undefined; tr.velInstruida = undefined; tr.nivelInstruido = undefined;
        return fim(true, 'retomar navegação (rota, níveis e velocidades do plano)');
      case 'proa': {
        const v = Number(valor); if (!Number.isFinite(v)) return fim(false, 'proa inválida');
        // a proa falada é magnética; o motor voa em graus verdadeiros
        tr.manual = true; tr.espera = undefined; instruirProa(a, this.verdadeiro(v), sentido);
        return fim(true, `${sentido === 'D' ? 'curva à direita ' : sentido === 'E' ? 'curva à esquerda ' : ''}proa ${String(Math.round(norm360(v)) || 360).padStart(3, '0')} magnética`);
      }
      case 'nivel': {
        const v = Number(valor); if (!Number.isFinite(v) || v <= 0) return fim(false, 'nível inválido');
        const alvo = Math.min(v, tr.perf.tetoFt);
        tr.nivelInstruido = alvo; instruirNivel(a, alvo);
        a.razaoVerticalFpm = razaoVerticalFpm(tr.perf, alvo > a.altFt ? 'subida' : 'descida', a.altFt, 'nominal');
        return fim(true, `nível/altitude ${fl(v)}${alvo < v ? ` — acima do teto do ${a.tipo} (${fl(tr.perf.tetoFt)}); mantém ${fl(alvo)}` : ''}`);
      }
      case 'velocidade': case 'mach': {
        const v = Number(valor); if (!Number.isFinite(v) || v <= 0) return fim(false, 'velocidade inválida');
        const r = limitarInstrucao(tr.perf, tipo === 'mach' ? { mach: v } : { casKt: v });
        tr.velInstruida = { casKt: r.casKt, mach: r.mach };
        const txt = (x: VelocidadeInstruida) => x.mach !== undefined ? `Mach ${x.mach.toFixed(2).replace('.', ',')}` : `velocidade ${Math.round(x.casKt!)} kt (IAS)`;
        return fim(true, `${txt(tipo === 'mach' ? { mach: v } : { casKt: v })}${r.nota ? ` — ${r.nota}; mantém ${txt(r)}` : ''}`);
      }
      case 'direto': {
        const nome = String(valor ?? '').toUpperCase();
        const k = tr.rota.findIndex((f, n) => n >= tr.i && f.nome === nome);
        if (k >= 0) tr.i = k;
        else {
          const p = FIXOS.get(nome); if (!p) return fim(false, `fixo ${nome} desconhecido`);
          tr.rota.splice(Math.min(tr.i, tr.rota.length), 0, { ...p, altFt: a.altAlvoFt, nome });
        }
        tr.manual = false; tr.espera = undefined;
        return fim(true, `direto ${nome}`);
      }
      case 'espera': {
        const nome = String(valor ?? '').toUpperCase();
        const p = tr.rota.find(f => f.nome === nome) ?? FIXOS.get(nome);
        if (!p) return fim(false, `fixo ${nome} desconhecido`);
        tr.espera = { fixo: nome, x: p.x, y: p.y, aproximacao: norm360(rumo(a.x, a.y, p.x, p.y)), fase: 'indo', decorridoS: 0, voltas: 0 };
        tr.manual = false;
        return fim(true, `espera em ${nome}, curvas à direita, aproximação (M) ${String(Math.round(this.magnetico(tr.espera.aproximacao)) % 360).padStart(3, '0')}`);
      }
      case 'ssr': {
        const c = String(valor ?? '');
        if (!/^[0-7]{4}$/.test(c)) return fim(false, `código ${c} inválido (4 dígitos de 0 a 7)`);
        if (SSR_RESERVADOS.includes(c)) return fim(false, `código ${c} reservado`);
        const dup = this.trafegos.find(t => t !== tr && t.pv.ssr === c);
        tr.pv.ssr = c;
        return fim(true, `código ${c}${dup ? ` — atenção: mesmo código de ${dup.a.id}` : ''}`);
      }
      case 'xfl': {
        const v = Number(valor); if (!Number.isFinite(v) || v <= 0) return fim(false, 'XFL inválido', 'coordenacao');
        tr.pv.xfl = v; tr.pv.xflCom = tr.proximo?.orgao;
        return fim(true, `XFL ${fl(v)} coordenado${tr.pv.xflCom ? ` com ${tr.pv.xflCom}` : ''}`, 'coordenacao');
      }
      case 'pista': {
        const rwy = String(valor ?? '').toUpperCase();
        if (!tr.destino || !tr.thr) return fim(false, 'só para chegadas');
        if (!AERODROMOS.find(x => x.icao === tr.destino)!.cabeceiras.some(c => c.rwy === rwy)) return fim(false, `pista ${rwy} não existe em ${tr.destino}`);
        const r = this.rotaChegada(tr.destino, [], rwy);
        tr.rota = r.rota; tr.i = 0; tr.thr = r.thr; tr.pista = r.pista; a.pista = r.pista;
        tr.manual = false; tr.espera = undefined; tr.nivelInstruido = undefined;
        return fim(true, `pista ${rwy} em ${tr.destino}: direto ${r.rota[0].nome} e aproximação`);
      }
      case 'frequencia':
        return fim(true, `frequência ${String(valor ?? '')} (registro do pseudopiloto)`);
    }
  }

  /** Nome do próximo fixo da rota (ou da espera), para a strip. */
  proximoFixo(tr: Trafego): string | null {
    if (tr.espera) return `${tr.espera.fixo} (espera)`;
    if (tr.manual) return null;
    return tr.rota.slice(tr.i).find(f => f.nome)?.nome ?? null;
  }
}
