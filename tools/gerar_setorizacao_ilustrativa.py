"""Gera data/variantes/setorizado.geojson: APP-SP, ACC-CW e ACC-BS divididos em setores (ILUSTRATIVO).

NÃO é a setorização real. Pedido do idealizador (08/12/2026): separar os órgãos por setores, cada um com sua
frequência. A divisão interna real está no modelo operacional de cada órgão (pode ser reservado) e não entra
no repositório. Aqui, divisões geométricas simples sobre os polígonos ilustrativos da Fase 1
(tools/gerar_espaco_ilustrativo.py), só para exercitar setor dono, handoff entre setores do mesmo órgão e
frequência por setor. Frequências: data/frequencias_ilustrativas.json (fictícias). Todas as medidas são de projeto:

 - APP-SP (círculo de 45 NM em SBSP, solo–FL195):
     1 Final: 20 NM no meio de SBSP–SBGR, solo–7.000 ft (as duas finais num setor só);
     2 Norte / 3 Sul: o resto até FL145, divididos na latitude do meio SBSP–SBGR;
     4 Alto: FL145–FL195, todo o círculo.
 - ACC-CW e ACC-BS (retângulos da Fase 1, solo–FL600): divididos no meridiano 45°W (oeste/leste) e no FL245
   (baixo/alto): 1 Oeste baixo, 2 Oeste alto, 3 Leste baixo, 4 Leste alto.
"""
import json, math, pathlib
OUT = pathlib.Path(__file__).resolve().parent.parent / 'data' / 'variantes' / 'setorizado.geojson'
FONTE = 'ILUSTRATIVO — setorização de projeto (tools/gerar_setorizacao_ilustrativa.py); não é a setorização real'
SBSP, SBGR = (-23.6261, -46.6564), (-23.4356, -46.4731)
MEIO = ((SBSP[0] + SBGR[0]) / 2, (SBSP[1] + SBGR[1]) / 2)
K = math.cos(math.radians(-23.5))

def circulo(lat, lon, r, n=64):
    return [(lon + r / 60 * math.sin(2 * math.pi * i / n) / math.cos(math.radians(lat)), lat + r / 60 * math.cos(2 * math.pi * i / n)) for i in range(n)]

def recorta_lat(poly, lat0, norte):
    dentro = (lambda p: p[1] >= lat0) if norte else (lambda p: p[1] <= lat0)
    corte = lambda a, b: (a[0] + (b[0] - a[0]) * (lat0 - a[1]) / (b[1] - a[1]), lat0)
    out = []
    for i, b in enumerate(poly):
        a = poly[i - 1]
        if dentro(b):
            if not dentro(a): out.append(corte(a, b))
            out.append(b)
        elif dentro(a): out.append(corte(a, b))
    return out

def ret(lat1, lon1, lat2, lon2): return [(lon1, lat1), (lon2, lat1), (lon2, lat2), (lon1, lat2)]

def feat(nome, orgao, piso, teto, prio, pts):
    anel = [[round(x, 5), round(y, 5)] for x, y in pts]; anel.append(anel[0])
    return {'type': 'Feature', 'properties': dict(nome=nome, orgao=orgao, piso_ft=piso, teto_ft=teto, fonte=FONTE,
            vigencia='n/a (ilustrativo)', prioridade=prio, ilustrativo=True), 'geometry': {'type': 'Polygon', 'coordinates': [anel]}}

tma = circulo(-23.50, -46.60, 45)
fs = [
  feat('APP-SP 1 (final)', 'APP-SP 1', 0, 7000, 60, circulo(*MEIO, 20)),
  feat('APP-SP 2 (norte)', 'APP-SP 2', 0, 14500, 40, recorta_lat(tma, MEIO[0], True)),
  feat('APP-SP 3 (sul)', 'APP-SP 3', 0, 14500, 40, recorta_lat(tma, MEIO[0], False)),
  feat('APP-SP 4 (alto)', 'APP-SP 4', 14500, 19500, 40, tma),
]
for acc, lat1, lat2 in (('ACC-CW', -26.5, -22.5), ('ACC-BS', -22.5, -19.0)):
  fs += [
    feat(f'{acc} 1 (oeste baixo)', f'{acc} 1', 0, 24500, 10, ret(lat1, -49.5, lat2, -45.0)),
    feat(f'{acc} 2 (oeste alto)', f'{acc} 2', 24500, 60000, 10, ret(lat1, -49.5, lat2, -45.0)),
    feat(f'{acc} 3 (leste baixo)', f'{acc} 3', 0, 24500, 10, ret(lat1, -45.0, lat2, -40.5)),
    feat(f'{acc} 4 (leste alto)', f'{acc} 4', 24500, 60000, 10, ret(lat1, -45.0, lat2, -40.5)),
  ]
OUT.write_text(json.dumps({'type': 'FeatureCollection', 'features': fs}, ensure_ascii=False, indent=1))
print(len(fs), 'volumes em', OUT)
