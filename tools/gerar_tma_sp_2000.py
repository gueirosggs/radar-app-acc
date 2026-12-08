"""Gera data/variantes/tma_sp_2000.geojson: variante "TMA-SP anos 2000" (RECONSTRUÇÃO ILUSTRATIVA).

NÃO é o limite oficial da época. Pedido do idealizador (08/12/2026): opção de simulação da TMA-SP dos anos 2000,
cujo contorno "parecia um boneco de neve", com os setores S1 a S5 e VFR. A pesquisa em fonte aberta não achou a
carta da época (a AIP/ARC antiga não está no AISWEB; a reestruturação TMA-SP Neo é de 20/05/2021, AIC N 16/21).
Por isso a forma abaixo é um ESBOÇO de projeto, a substituir pela carta da época (AIP ENR 2.1 ou ARC) e pela
divisão de setores que os controladores da época validarem. Toda medida aqui é escolha de projeto:

 - contorno: dois círculos sobrepostos ("boneco de neve"): corpo de 40 NM em SBSP/SBGR e cabeça de 25 NM ao
   norte, cobrindo SBKP; do solo ao FL195 (como a TMA da Fase 1).
 - S4 final Guarulhos e S5 final São Paulo: círculo de 12 NM no aeródromo, solo a 6.000 ft, divididos pela
   mediatriz SBSP–SBGR (as duas finais estão a ~12 NM uma da outra).
 - S3 transição e saída: toda a TMA de 13.500 ft ao FL195; recebe também a delegação do corredor SP-RJ.
 - S1 alimentação sul / S2 alimentação norte: o resto da TMA de 1.500 a 13.500 ft, divididos na latitude de SBGR.
 - VFR: do solo a 1.500 ft fora das finais (visual abaixo da TMA). O simulador não tem tráfego VFR (posição vazia);
   corredores visuais não estão desenhados.
"""
import json, math, pathlib
OUT = pathlib.Path(__file__).resolve().parent.parent / 'data' / 'variantes' / 'tma_sp_2000.geojson'
FONTE = 'RECONSTRUÇÃO ILUSTRATIVA "TMA-SP anos 2000" (tools/gerar_tma_sp_2000.py); substituir pela carta da época'
SBSP, SBGR, SBKP = (-23.6261, -46.6564), (-23.4356, -46.4731), (-23.0069, -47.1344)

def circulo(lat, lon, r, n=64):
    return [(lon + r / 60 * math.sin(2 * math.pi * i / n) / math.cos(math.radians(lat)), lat + r / 60 * math.cos(2 * math.pi * i / n)) for i in range(n)]

def recorta(poly, dentro, corte):
    """Sutherland–Hodgman contra um semiplano: dentro(p) → bool; corte(a, b) → ponto na borda."""
    out = []
    for i, b in enumerate(poly):
        a = poly[i - 1]
        if dentro(b):
            if not dentro(a): out.append(corte(a, b))
            out.append(b)
        elif dentro(a): out.append(corte(a, b))
    return out

def semiplano(n, c):
    """Semiplano n·(p) >= c (p = (lon, lat) com lon escalado pelo cosseno)."""
    k = math.cos(math.radians(-23.5))
    f = lambda p: n[0] * p[0] * k + n[1] * p[1] - c
    return (lambda p: f(p) >= 0), (lambda a, b: (a[0] + (b[0] - a[0]) * f(a) / (f(a) - f(b)), a[1] + (b[1] - a[1]) * f(a) / (f(a) - f(b))))

def uniao_circulos(c1, r1, c2, r2):
    """Contorno de dois círculos sobrepostos: pontos de cada um que não estão dentro do outro, em ordem angular."""
    k = math.cos(math.radians(-23.5))
    dent = lambda p, c, r: math.hypot((p[0] - c[1]) * k, p[1] - c[0]) * 60 < r
    pts = [p for p in circulo(*c1, r1, 128) if not dent(p, c2, r2)] + [p for p in circulo(*c2, r2, 96) if not dent(p, c1, r1)]
    cx, cy = sum(p[0] for p in pts) / len(pts), sum(p[1] for p in pts) / len(pts)
    return sorted(pts, key=lambda p: math.atan2(p[1] - cy, (p[0] - cx) * k))

def feat(nome, orgao, piso, teto, prio, pts):
    anel = [[round(x, 5), round(y, 5)] for x, y in pts]; anel.append(anel[0])
    return {'type': 'Feature', 'properties': dict(nome=nome, orgao=orgao, piso_ft=piso, teto_ft=teto, fonte=FONTE,
            vigencia='anos 2000 (reconstrução, a validar)', prioridade=prio, ilustrativo=True), 'geometry': {'type': 'Polygon', 'coordinates': [anel]}}

corpo = ((SBSP[0] + SBGR[0]) / 2, (SBSP[1] + SBGR[1]) / 2)
cabeca = (-22.95, -46.85)
tma = uniao_circulos(corpo, 40, cabeca, 25)
# mediatriz SBSP–SBGR: normal = SBGR − SBSP (em NM-ish), passa pelo meio
k = math.cos(math.radians(-23.5))
nx, ny = (SBGR[1] - SBSP[1]) * k, SBGR[0] - SBSP[0]
c = nx * corpo[1] * k + ny * corpo[0]
lado_gr = semiplano((nx, ny), c); lado_sp = semiplano((-nx, -ny), -c)
s4 = recorta(circulo(*SBGR, 12), *lado_gr)
s5 = recorta(circulo(*SBSP, 12), *lado_sp)
norte = semiplano((0, 1), SBGR[0]); sul = semiplano((0, -1), -SBGR[0])
s2 = recorta(tma, *norte); s1 = recorta(tma, *sul)
fs = [
  feat('TMA-SP 2000 S4 (final Guarulhos)', 'APP-SP S4', 0, 6000, 60, s4),
  feat('TMA-SP 2000 S5 (final São Paulo)', 'APP-SP S5', 0, 6000, 60, s5),
  feat('TMA-SP 2000 S3 (transição e saída)', 'APP-SP S3', 13500, 19500, 50, tma),
  feat('TMA-SP 2000 S1 (alimentação sul)', 'APP-SP S1', 1500, 13500, 40, s1),
  feat('TMA-SP 2000 S2 (alimentação norte)', 'APP-SP S2', 1500, 13500, 40, s2),
  feat('TMA-SP 2000 VFR (abaixo da TMA)', 'APP-SP VFR', 0, 1500, 35, tma),
]
OUT.parent.mkdir(parents=True, exist_ok=True)
OUT.write_text(json.dumps({'type': 'FeatureCollection', 'features': fs}, ensure_ascii=False, indent=1))
print(len(fs), 'volumes em', OUT)
