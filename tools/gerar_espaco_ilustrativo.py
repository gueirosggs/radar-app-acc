"""Gera data/airspace/*.geojson ILUSTRATIVOS para a Fase 1 do prompt principal.

NÃO são os limites oficiais. Formas simples (círculos e retângulos) só para exercitar o motor:
setor dono, transferências, filtro por console e volumes 3D. Fase 2: substituir pelos limites da
AIP Brasil ENR 2.1 (AISWEB/DECEA). Centros aproximados nos aeródromos de data/airports.json.
"""
import json, math, pathlib
OUT = pathlib.Path(__file__).resolve().parent.parent / 'data' / 'airspace'
FONTE = 'ILUSTRATIVO — Fase 1 (gerado por tools/gerar_espaco_ilustrativo.py); substituir por AIP ENR 2.1'

def circulo(lat, lon, raio_nm, n=48):
    pts = []
    for i in range(n + 1):
        az = 2 * math.pi * i / n
        pts.append([round(lon + raio_nm / 60 * math.sin(az) / math.cos(math.radians(lat)), 5), round(lat + raio_nm / 60 * math.cos(az), 5)])
    return [pts]

def ret(lat1, lon1, lat2, lon2):
    return [[[lon1, lat1], [lon2, lat1], [lon2, lat2], [lon1, lat2], [lon1, lat1]]]

def feat(nome, orgao, piso, teto, prioridade, coords, **extra):
    return {'type': 'Feature', 'properties': dict(nome=nome, orgao=orgao, piso_ft=piso, teto_ft=teto, fonte=FONTE,
            vigencia='n/a (ilustrativo)', prioridade=prioridade, ilustrativo=True, **extra),
            'geometry': {'type': 'Polygon', 'coordinates': coords}}

volumes = {
  # TMAs: do solo ao FL195 (ilustrativo), prioridade sobre o ACC
  'tma_sp.geojson': [feat('TMA-SP', 'APP-SP', 0, 19500, 30, circulo(-23.50, -46.60, 45))],
  'tma_rj.geojson': [feat('TMA-RJ', 'APP-RJ', 0, 19500, 30, circulo(-22.85, -43.25, 40))],
  # Corredor da ponte aérea entre as TMAs: pertence ao ACC-CW, delegável ao APP conforme a fase (delegacao.json)
  'corredor_ponte_aerea.geojson': [feat('Corredor SP-RJ', 'ACC-CW', 6000, 19500, 40, ret(-23.45, -45.95, -22.95, -43.85), delegavel=True)],
  # ACCs: divisão ilustrativa norte/sul na latitude 22°30'S, até FL600
  'acc_bs.geojson': [feat('ACC-BS (parte)', 'ACC-BS', 0, 60000, 10, ret(-22.5, -49.5, -19.0, -40.5))],
  'acc_cw.geojson': [feat('ACC-CW (parte)', 'ACC-CW', 0, 60000, 10, ret(-26.5, -49.5, -22.5, -40.5))],
}
OUT.mkdir(parents=True, exist_ok=True)
for nome, fs in volumes.items():
    (OUT / nome).write_text(json.dumps({'type': 'FeatureCollection', 'features': fs}, ensure_ascii=False, indent=1))
print(len(volumes), 'arquivos em', OUT)
