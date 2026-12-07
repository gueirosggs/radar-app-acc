"""Gera data/airports.json a partir dos dados transcritos da AISWEB (DECEA).

Fonte: https://aisweb.decea.mil.br/?i=aerodromos&codigo=<ICAO> — ROTAER e tabela
"Distância(s) declarada(s)" (coluna COORDENADAS = cabeceira em uso, já deslocada quando há deslocamento).
Consulta em 07/12/2026 (página "Última atualização: 03/12/2026"). Conferir edição vigente antes de usar.

Valores BRUTOS ficam aqui, como publicados. Valores DERIVADOS (rumo verdadeiro, distância entre
cabeceiras, afastamento entre eixos de pistas paralelas) são calculados no elipsoide WGS-84 (Vincenty)
e checados contra a LDA publicada. Sem dados operacionais restritos: tudo é de "Uso Ostensivo".

Uso: python3 tools/build_airports.py   → grava data/airports.json e imprime as verificações.
"""
import json, math, pathlib

def dms(s):
    """'S 15 52 50.41' ou 'S15 52 50' → graus decimais (negativo para S/W)."""
    s = s.strip(); h = s[0]; d, m, sec = s[1:].split()
    v = int(d) + int(m) / 60 + float(sec) / 3600
    return -v if h in 'SW' else v

# (icao, nome, arp_lat, arp_lon, elev_ft, amdt, fir_orgao, [(rwy, tora, toda, asda, lda, lat, lon, desloc_m)])
BRUTO = [
 ('SBBR', 'Brasília', 'S 15 52 16', 'W 047 55 07', 3498, 'D-AMDT 27/26', 'SBBS (CINDACTA 1)', [
   ('11R', 3150, 3300, 3150, 3150, 'S 15 52 50.41', 'W 47 56 23.96', 0),
   ('29L', 3300, 3300, 3300, 3150, 'S 15 52 43.62', 'W 47 54 38.33', 150),
   ('11L', 3050, 3200, 3050, 3050, 'S 15 51 48.86', 'W 47 55 39.22', 0),
   ('29R', 3200, 3200, 3200, 3050, 'S 15 51 42.26', 'W 47 53 56.94', 150)]),
 ('SBSP', 'São Paulo/Congonhas', 'S 23 37 34', 'W 046 39 23', 2634, 'D-AMDT 47/26 (D-AMDT 50/26 publicada)', 'SBBS (CRCEA-SE)', [
   ('17L', 1345, 1345, 1345, 1195, 'S 23 37 15', 'W 046 39 29', 0),
   ('35R', 1345, 1345, 1345, 1195, 'S 23 37 52', 'W 046 39 03', 0),
   ('17R', 1760, 1883, 1760, 1660, 'S 23 37 15', 'W 046 39 38', 103),
   ('35L', 1760, 1883, 1760, 1660, 'S 23 38 03', 'W 046 39 04', 27)]),
 ('SBGR', 'Guarulhos', 'S 23 26 08', 'W 046 28 23', 2461, 'D-AMDT 49/26', 'SBBS (CRCEA-SE)', [
   ('10L', 3700, 3700, 3760, 3610, 'S 23 26 03', 'W 046 28 57', 90),
   ('28R', 3700, 3700, 3760, 3640, 'S 23 25 30', 'W 046 26 57', 60),
   ('10R', 3000, 3300, 3060, 3000, 'S 23 26 20', 'W 046 29 13', 0),
   ('28L', 3000, 3000, 3060, 3000, 'S 23 25 52', 'W 046 27 32', 0)]),
 ('SBKP', 'Viracopos', 'S 23 00 25', 'W 047 08 04', 2170, 'D-AMDT 47/26 (D-AMDT 50/26 publicada)', 'SBBS (CRCEA-SE)', [
   ('15', 3150, 3390, 3150, 3150, 'S 22 59 55', 'W 047 08 49', 0),
   ('33', 3240, 3390, 3240, 3150, 'S 23 00 59', 'W 047 07 19', 0)]),
 ('SBMT', 'Campo de Marte', 'S 23 30 33', 'W 046 38 15', 2372, 'D-AMDT 49/26', 'SBBS (CRCEA-SE)', [
   ('12', 1450, 1450, 1524, 1224, 'S 23 30 29.93', 'W 046 38 32.84', 300),
   ('30', 1300, 1300, 1510, 1360, 'S 23 30 36.58', 'W 046 37 53.06', 150)]),
 ('SBSJ', 'São José dos Campos', 'S 23 13 44', 'W 045 52 16', 2123, 'D-AMDT 42/26', 'SBBS (CRCEA-SE)', [
   ('16', 2675, 2675, 2958, 2675, 'S 23 13 11', 'W 045 52 19', 0),
   ('34', 2675, 2675, 2675, 2675, 'S 23 14 12', 'W 045 51 12', 0)]),
 ('SBRJ', 'Rio de Janeiro/Santos Dumont', 'S 22 54 36', 'W 043 09 45', 10, 'D-AMDT 33/26', 'SBCW (CRCEA-SE)', [
   ('02L', 1260, 1260, 1260, 1260, 'S 22 54 57', 'W 043 09 48', 0),
   ('20R', 1260, 1260, 1260, 1260, 'S 22 54 17', 'W 043 09 50', 0),
   ('02R', 1323, 1323, 1323, 1323, 'S 22 54 59', 'W 043 09 45', 0),
   ('20L', 1323, 1323, 1323, 1323, 'S 22 54 17', 'W 043 09 48', 0)]),
 ('SBGL', 'Rio de Janeiro/Galeão', 'S 22 48 36', 'W 043 15 02', 28, 'D-AMDT 41/26', 'SBCW (CRCEA-SE)', [
   ('10', 4000, 4000, 4000, 4000, 'S 22 48 07', 'W 043 15 19', 0),
   ('28', 4000, 4000, 4000, 4000, 'S 22 47 32', 'W 043 13 04', 0),
   ('15', 3060, 3180, 3060, 2930, 'S 22 48 47', 'W 043 15 46', 130),
   ('33', 3050, 3180, 3050, 2930, 'S 22 49 43', 'W 043 14 22', 120)]),
 ('SBJR', 'Jacarepaguá', 'S 22 59 15', 'W 043 22 12', 10, 'D-AMDT 48/26', 'SBCW (CRCEA-SE)', [
   ('03', 900, 900, 900, 900, 'S 22 59 27', 'W 043 22 21', 0),
   ('21', 900, 900, 900, 900, 'S 22 58 58', 'W 043 22 19', 0)]),
]

# Comprimento físico pelo ROTAER, quando difere da maior TORA (ex.: SBMT 1600x45).
COMPRIMENTO_ROTAER = {'SBMT': 1600}

A, F = 6378137.0, 1 / 298.257223563
B = A * (1 - F)
def vincenty(lat1, lon1, lat2, lon2):
    """Distância (m) e azimute inicial verdadeiro (°) no WGS-84."""
    L = math.radians(lon2 - lon1); U1 = math.atan((1 - F) * math.tan(math.radians(lat1)))
    U2 = math.atan((1 - F) * math.tan(math.radians(lat2))); lam = L
    for _ in range(200):
        sl, cl = math.sin(lam), math.cos(lam)
        ss = math.hypot(math.cos(U2) * sl, math.cos(U1) * math.sin(U2) - math.sin(U1) * math.cos(U2) * cl)
        cs = math.sin(U1) * math.sin(U2) + math.cos(U1) * math.cos(U2) * cl
        sg = math.atan2(ss, cs); sa = math.cos(U1) * math.cos(U2) * sl / ss
        c2a = 1 - sa * sa; c2m = cs - 2 * math.sin(U1) * math.sin(U2) / c2a if c2a else 0
        C = F / 16 * c2a * (4 + F * (4 - 3 * c2a)); lp = lam
        lam = L + (1 - C) * F * sa * (sg + C * ss * (c2m + C * cs * (-1 + 2 * c2m * c2m)))
        if abs(lam - lp) < 1e-12: break
    u2 = c2a * (A * A - B * B) / (B * B)
    a_ = 1 + u2 / 16384 * (4096 + u2 * (-768 + u2 * (320 - 175 * u2))); b_ = u2 / 1024 * (256 + u2 * (-128 + u2 * (74 - 47 * u2)))
    ds = b_ * ss * (c2m + b_ / 4 * (cs * (-1 + 2 * c2m * c2m) - b_ / 6 * c2m * (-3 + 4 * ss * ss) * (-3 + 4 * c2m * c2m)))
    az = math.degrees(math.atan2(math.cos(U2) * math.sin(lam), math.cos(U1) * math.sin(U2) - math.sin(U1) * math.cos(U2) * math.cos(lam)))
    return B * a_ * (sg - ds), az % 360

def oposta(r):
    n = (int(r[:2]) + 18 - 1) % 36 + 1
    lado = {'L': 'R', 'R': 'L', 'C': 'C'}.get(r[2:], '')
    return f'{n:02d}{lado}'

saida, avisos = [], []
for icao, nome, alat, alon, elev, amdt, fir, rwys in BRUTO:
    cab = {r[0]: dict(rwy=r[0], tora_m=r[1], toda_m=r[2], asda_m=r[3], lda_m=r[4], lat=dms(r[5]), lon=dms(r[6]),
                      deslocamento_m=r[7], precisao_coord='0,01"' if '.' in r[5] else '1" (~30 m)') for r in rwys}
    for c in cab.values():
        o = cab[oposta(c['rwy'])]
        d, az = vincenty(c['lat'], c['lon'], o['lat'], o['lon'])
        c['rumo_verdadeiro_deg'] = round(az, 2)
        c['dist_thr_thr_m'] = round(d)
        tol = 15 if c['precisao_coord'].startswith('0,01') else 60
        # O que a coluna COORDENADAS representa varia entre aeródromos; classificar comparando com:
        #  - comprimento entre cabeceiras deslocadas = maior TORA − deslocamentos das duas cabeceiras;
        #  - comprimento físico ≈ maior TORA do par.
        comp = COMPRIMENTO_ROTAER.get(icao, max(c['tora_m'], o['tora_m']))
        entre_desloc = comp - c['deslocamento_m'] - o['deslocamento_m']
        if abs(d - entre_desloc) <= tol and (c['deslocamento_m'] or o['deslocamento_m']):
            c['coord_representa'] = 'cabeceira deslocada (em uso)'
        elif abs(d - c['lda_m']) <= tol and (c['deslocamento_m'] or o['deslocamento_m']):
            c['coord_representa'] = 'cabeceira deslocada (em uso)'
        elif abs(d - comp) <= tol:
            c['coord_representa'] = 'extremidade física da pista'
        else:
            c['coord_representa'] = 'indeterminado'
            avisos.append(f"{icao} {c['rwy']}: THR→THR {d:.0f} m não bate com TORA {comp} m nem com {entre_desloc} m — conferir na carta ADC")
    # afastamento entre eixos de pistas paralelas (mesmo número, sufixo L/R)
    paralelas = []
    nums = {}
    for r in cab:
        if r[2:] in ('L', 'R'): nums.setdefault(r[:2], []).append(r)
    for n, par in nums.items():
        if len(par) == 2 and par[0] < oposta(par[0]):
            a, b = cab[par[0]], cab[oposta(par[0])]   # eixo da pista 1
            p = cab[par[1]]
            d_ap, az_ap = vincenty(a['lat'], a['lon'], p['lat'], p['lon'])
            sep = abs(d_ap * math.sin(math.radians(az_ap - a['rumo_verdadeiro_deg'])))
            paralelas.append(dict(pistas=[f"{par[0]}/{oposta(par[0])}", f"{par[1]}/{oposta(par[1])}"], afastamento_eixos_m=round(sep),
                                  # Doc 4444 (esteira): paralelas a menos de 760 m contam como pista única — conferir edição vigente
                                  esteira_pista_unica=sep < 760))
    saida.append(dict(icao=icao, nome=nome, arp=dict(lat=dms(alat), lon=dms(alon)), elev_ft=elev, rotaer=amdt, fir_orgao=fir,
                      cabeceiras=list(cab.values()), paralelas=paralelas))

doc = dict(_escopo='Escopo atual: APP-SP, APP-RJ, ACC-CW, ACC-BS e TWRs da área do CRCEA-SE. SBBR mantido só como referência do curso ATM 015 (FIR SBBS/CINDACTA 1), fora da área.', _fonte='AISWEB/DECEA, ROTAER e distâncias declaradas, consulta 07/12/2026 (página atualizada em 03/12/2026). Uso Ostensivo.',
           _aviso='Conferir edição vigente (AIRAC). Coordenadas WGS-84. Rumos verdadeiros e distâncias são derivados (Vincenty).',
           _regra_paralelas='ICAO Doc 4444: para esteira, paralelas com afastamento < 760 m tratadas como pista única (conferir edição vigente).',
           avisos=avisos, aerodromos=saida)
p = pathlib.Path(__file__).resolve().parent.parent / 'data' / 'airports.json'
p.write_text(json.dumps(doc, ensure_ascii=False, indent=1))
for a in saida:
    print(a['icao'], ' '.join(f"{c['rwy']}:{c['rumo_verdadeiro_deg']:.1f}°/{c['dist_thr_thr_m']}m[{c['coord_representa'][:6]}]" for c in a['cabeceiras']),
          '|', '; '.join(f"{'/'.join(x['pistas'])} {x['afastamento_eixos_m']} m{' → PISTA ÚNICA p/ esteira' if x['esteira_pista_unica'] else ''}" for x in a['paralelas']))
print('avisos:', avisos or 'nenhum')
