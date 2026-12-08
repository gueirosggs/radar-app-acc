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

# Corredor SP-RJ alinhado ao rumo MAGNÉTICO 090/270 (decisão do usuário, 08/12/2026: com a tela em norte magnético,
# o corredor fica paralelo à base do monitor). Suposição de desenho, A CONFERIR com a AIP ENR 3 / carta ENRC vigente.
DECLINACAO_W = 22            # mesma de core/geo.ts DECLINACAO_W_PADRAO
EIXO_MAG = 90                # rumo magnético do eixo (sentido SP→RJ)
EIXO_VERD = EIXO_MAG - DECLINACAO_W   # 068° verdadeiro
_ARP = {a['icao']: a['arp'] for a in json.loads((OUT.parent / 'airports.json').read_text())['aerodromos']}
MEIO_SP_RJ = ((_ARP['SBSP']['lat'] + _ARP['SBRJ']['lat']) / 2, (_ARP['SBSP']['lon'] + _ARP['SBRJ']['lon']) / 2)   # meio SBSP–SBRJ

def faixa(lat0, lon0, rumo_verd, meio_comp_nm, meia_larg_nm):
    """Retângulo centrado em (lat0, lon0), eixo no rumo verdadeiro dado (aproximação plana local)."""
    a = math.radians(rumo_verd); ux, uy = math.sin(a), math.cos(a); nx, ny = math.cos(a), -math.sin(a)
    k = math.cos(math.radians(lat0))
    pts = []
    for s, t in [(-1, -1), (1, -1), (1, 1), (-1, 1), (-1, -1)]:
        e = s * meio_comp_nm * ux + t * meia_larg_nm * nx; n = s * meio_comp_nm * uy + t * meia_larg_nm * ny
        pts.append([round(lon0 + e / 60 / k, 5), round(lat0 + n / 60, 5)])
    return [pts]

def feat(nome, orgao, piso, teto, prioridade, coords, **extra):
    return {'type': 'Feature', 'properties': dict(nome=nome, orgao=orgao, piso_ft=piso, teto_ft=teto, fonte=FONTE,
            vigencia='n/a (ilustrativo)', prioridade=prioridade, ilustrativo=True, **extra),
            'geometry': {'type': 'Polygon', 'coordinates': coords}}

volumes = {
  # TMAs: do solo ao FL195 (ilustrativo), prioridade sobre o ACC
  'tma_sp.geojson': [feat('TMA-SP', 'APP-SP', 0, 19500, 30, circulo(-23.50, -46.60, 45))],
  'tma_rj.geojson': [feat('TMA-RJ', 'APP-RJ', 0, 19500, 30, circulo(-22.85, -43.25, 40))],
  # Corredor da ponte aérea entre as TMAs: pertence ao ACC-CW, delegável ao APP conforme a fase (delegacao.json)
  # eixo 090/270°M (= 068/248°V com 22°W) pelo meio SBSP–SBRJ; 120 NM × 30 NM (largura igual à versão anterior)
  'corredor_ponte_aerea.geojson': [feat('Corredor SP-RJ', 'ACC-CW', 6000, 19500, 40, faixa(*MEIO_SP_RJ, EIXO_VERD, 60, 15), delegavel=True,
                                        eixo_magnetico='090/270', a_conferir='rumo do eixo: suposição de desenho; conferir AIP ENR 3 / ENRC')],
  # ACCs: divisão ilustrativa norte/sul na latitude 22°30'S, até FL600
  'acc_bs.geojson': [feat('ACC-BS (parte)', 'ACC-BS', 0, 60000, 10, ret(-22.5, -49.5, -19.0, -40.5))],
  'acc_cw.geojson': [feat('ACC-CW (parte)', 'ACC-CW', 0, 60000, 10, ret(-26.5, -49.5, -22.5, -40.5))],
}
OUT.mkdir(parents=True, exist_ok=True)
for nome, fs in volumes.items():
    (OUT / nome).write_text(json.dumps({'type': 'FeatureCollection', 'features': fs}, ensure_ascii=False, indent=1))
print(len(volumes), 'arquivos em', OUT)
