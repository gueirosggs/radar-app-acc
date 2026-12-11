#!/usr/bin/env python3
"""
Gera data/siros_grade.json: a grade de voos programados (SIROS/ANAC) que o simulador carrega por dia e hora,
como o simulador de torre faz com a grade HOTRAN de SBSP (simulador-twr-mpsa, v5.20.0).

Fonte: ANAC, SIROS API (https://sas.anac.gov.br/sas/siros_api/), endpoint api/voos?dataReferencia=ddmmaaaa,
voos registrados das empresas com outorga (Res. ANAC 440/2017). Horários em UTC. Dado público.
Coordenadas dos aeródromos brasileiros: REDEMET/DECEA, endpoint /aerodromos/?pais=Brasil.
Aeródromos estrangeiros: ponto APROXIMADO por região do prefixo ICAO (ver REGIOES); só serve para escolher a
direção de entrada e o cruzamento da área, nunca como coordenada do aeródromo.

Uso (rodar com python3 -I; os JSON baixados são dados não confiáveis e ficam fora do repositório):
  python3 -I tools/importar_siros.py --dia UTIL=v_14122026.json --dia SAB=v_19122026.json \
      --dia DOM=v_20122026.json --coords redemet_aerodromos.json --saida data/siros_grade.json

Decisão do idealizador (11/12/2026): indicativos REAIS da grade (empresa ICAO + número do voo), para o
simulador ficar o mais próximo do real; substitui a decisão de 08/12/2026 (só densidade e mistura).
"""
import argparse, json, math, os, sys

AREA = {'SBSP', 'SBGR', 'SBKP', 'SBRJ', 'SBGL'}   # aeródromos com pista em uso no simulador (core/cenario.ts PISTAS_EM_USO)
DIAS = {'UTIL': 'Segunda a sexta', 'SAB': 'Sábado', 'DOM': 'Domingo'}
# Ponto aproximado (lat, lon) por região ICAO — só direção. Escolha de projeto; não é coordenada de aeródromo.
REGIOES = {
    'K': (38, -90), 'C': (48, -80), 'M': (20, -90), 'T': (18, -66), 'SA': (-34, -60), 'SC': (-33, -71),
    'SE': (-1, -79), 'SG': (-25, -57), 'SK': (5, -74), 'SL': (-17, -65), 'SM': (5, -55), 'SP': (-12, -77),
    'SU': (-34, -56), 'SV': (10, -67), 'L': (45, 5), 'E': (52, 5), 'G': (12, -10), 'D': (8, 0), 'F': (-26, 25),
    'H': (5, 38), 'O': (25, 52), 'Z': (40, 116), 'V': (20, 80), 'R': (35, 135), 'Y': (-30, 140),
}


def num(lat_lon):
    return float(lat_lon[0]), float(lat_lon[1])


def coord(icao, br):
    if icao in br:
        return br[icao], False
    for k in (icao[:2], icao[:1]):
        if k in REGIOES:
            return REGIOES[k], True
    return None, True


def minutos(s, ref):
    """'dd/mm/aaaa hh:mm' UTC → minutos desde 00:00 UTC do dia de referência (pode passar de 1440 ou ser < 0)."""
    from datetime import datetime
    t = datetime.strptime(s, '%d/%m/%Y %H:%M'); r = datetime.strptime(ref, '%d/%m/%Y')
    return int((t - r).total_seconds() // 60)


def poligonos(raiz):
    out = []
    for n in ('acc_bs.geojson', 'acc_cw.geojson', 'tma_sp.geojson', 'tma_rj.geojson'):
        g = json.load(open(os.path.join(raiz, 'data', 'airspace', n), encoding='utf-8'))
        for f in g['features']:
            geo = f['geometry']
            aneis = geo['coordinates'] if geo['type'] == 'Polygon' else [p[0] for p in geo['coordinates']]
            out.append(aneis[0])
    return out


def dentro(lon, lat, anel):
    c = False; j = len(anel) - 1
    for i in range(len(anel)):
        xi, yi = anel[i]; xj, yj = anel[j]
        if (yi > lat) != (yj > lat) and lon < (xj - xi) * (lat - yi) / (yj - yi) + xi:
            c = not c
        j = i
    return c


def ortodromica(a, b, n=60):
    """Pontos (lat, lon) ao longo da ortodrômica a→b (interpolação esférica)."""
    la1, lo1, la2, lo2 = map(math.radians, (a[0], a[1], b[0], b[1]))
    p1 = (math.cos(la1) * math.cos(lo1), math.cos(la1) * math.sin(lo1), math.sin(la1))
    p2 = (math.cos(la2) * math.cos(lo2), math.cos(la2) * math.sin(lo2), math.sin(la2))
    d = math.acos(max(-1, min(1, sum(x * y for x, y in zip(p1, p2)))))
    pts = []
    for k in range(n + 1):
        f = k / n
        if d < 1e-9:
            v = p1
        else:
            s1 = math.sin((1 - f) * d) / math.sin(d); s2 = math.sin(f * d) / math.sin(d)
            v = tuple(s1 * x + s2 * y for x, y in zip(p1, p2))
        pts.append((math.degrees(math.atan2(v[2], math.hypot(v[0], v[1]))), math.degrees(math.atan2(v[1], v[0]))))
    return pts


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--dia', action='append', required=True, help='PERFIL=arquivo.json (UTIL, SAB, DOM)')
    ap.add_argument('--coords', required=True)
    ap.add_argument('--saida', required=True)
    a = ap.parse_args()
    raiz = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    br = {x['cod']: num((x['lat_dec'], x['lon_dec'])) for x in json.load(open(a.coords, encoding='utf-8'))['data'] if x.get('lat_dec')}
    polis = poligonos(raiz)
    usados, aprox, saida = set(), set(), {'fonte': 'ANAC — SIROS API (api/voos), voos registrados (Res. ANAC 440/2017); horários UTC',
                                         'coords': 'REDEMET/DECEA /aerodromos (Brasil); estrangeiros por região ICAO (aproximado, só direção)',
                                         'campos': ['indicativo', 'equipamento', 'origem', 'destino', 'partida_min_utc', 'chegada_min_utc', 'classe'],
                                         'classes': {'A': 'chegada a aeródromo da área', 'D': 'partida', 'AD': 'origem e destino na área', 'S': 'sobrevoo (ortodrômica corta a área)'},
                                         'dias': {}, 'aerodromos': {}}
    for par in a.dia:
        perfil, arq = par.split('=', 1)
        raw = json.load(open(arq, encoding='utf-8')); voos = json.loads(raw) if isinstance(raw, str) else raw
        ref = voos[0]['dt_referencia']; linhas = []; cont = {'A': 0, 'D': 0, 'AD': 0, 'S': 0}
        for v in voos:
            o, d = v['sg_icao_origem'], v['sg_icao_destino']
            if not v.get('dt_partida_prevista_utc') or not v.get('dt_chegada_prevista_utc'):
                continue
            if o in AREA and d in AREA: cl = 'AD'
            elif d in AREA: cl = 'A'
            elif o in AREA: cl = 'D'
            else:
                co, ao = coord(o, br); cd, ad = coord(d, br)
                if not co or not cd: continue
                if not any(dentro(lo, la, p) for la, lo in ortodromica(co, cd) for p in polis): continue
                cl = 'S'
            ind = v['sg_empresa_icao'] + str(int(v['nr_voo'])) if v['nr_voo'].isdigit() else v['sg_empresa_icao'] + v['nr_voo']
            linhas.append([ind, v['sg_equipamento_icao'], o, d, minutos(v['dt_partida_prevista_utc'], ref), minutos(v['dt_chegada_prevista_utc'], ref), cl])
            cont[cl] += 1; usados |= {o, d}
        linhas.sort(key=lambda r: (r[4], r[0]))
        saida['dias'][perfil] = {'ref': ref, 'rotulo': f'{DIAS.get(perfil, perfil)} (ref. {ref})', 'voos': linhas}
        print(perfil, ref, len(voos), 'voos no Brasil →', len(linhas), 'na grade', cont)
    for i in sorted(usados):
        c, ap_ = coord(i, br)
        if c: saida['aerodromos'][i] = [round(c[0], 4), round(c[1], 4)] + ([1] if ap_ else [])
        if ap_: aprox.add(i)
    print('aeródromos', len(saida['aerodromos']), 'aproximados', len(aprox))
    json.dump(saida, open(a.saida, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    print('gravado', a.saida, os.path.getsize(a.saida), 'bytes')


if __name__ == '__main__':
    sys.exit(main())
