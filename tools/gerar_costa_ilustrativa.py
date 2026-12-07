"""Gera data/coast.geojson ILUSTRATIVO (Fase 1): linha de costa GENERALIZADA de Vitória a Guaratuba.

NÃO é cartografia oficial. Pontos aproximados de localidades costeiras (precisão de ~0,05°, alguns km),
digitados à mão só para orientar a tela. Fase 2: substituir por base oficial (IBGE BC250 ou a carta
do DECEA). Ordem: de sul para norte.
"""
import json, pathlib
OUT = pathlib.Path(__file__).resolve().parent.parent / 'data' / 'coast.geojson'
PONTOS = [  # (localidade, lat, lon)
    ('Guaratuba', -25.88, -48.57), ('Paranaguá (barra)', -25.55, -48.35), ('Cananéia', -25.02, -47.93),
    ('Ilha Comprida', -24.70, -47.50), ('Peruíbe', -24.32, -47.00), ('Itanhaém', -24.18, -46.79),
    ('Santos', -23.98, -46.33), ('Guarujá', -24.00, -46.20), ('Bertioga', -23.85, -46.14),
    ('São Sebastião', -23.80, -45.40), ('Caraguatatuba', -23.62, -45.41), ('Ubatuba', -23.43, -45.07),
    ('Paraty', -23.22, -44.71), ('Angra dos Reis', -23.00, -44.30), ('Mangaratiba', -22.96, -44.04),
    ('Sepetiba', -22.97, -43.70), ('Barra de Guaratiba', -23.06, -43.57), ('Copacabana', -22.98, -43.19),
    ('Niterói', -22.93, -43.10), ('Maricá', -22.97, -42.80), ('Saquarema', -22.93, -42.50),
    ('Arraial do Cabo', -22.97, -42.02), ('Búzios', -22.75, -41.88), ('Macaé', -22.37, -41.78),
    ('Cabo de São Tomé', -22.00, -41.00), ('São João da Barra', -21.64, -41.05), ('Itapemirim', -21.00, -40.83),
    ('Vitória', -20.32, -40.29),
]
fc = {'type': 'FeatureCollection', 'features': [{
    'type': 'Feature',
    'properties': {'nome': 'Costa SE (generalizada)', 'ilustrativo': True,
                   'fonte': 'ILUSTRATIVO — Fase 1 (tools/gerar_costa_ilustrativa.py); substituir por base oficial',
                   'localidades': [p[0] for p in PONTOS]},
    'geometry': {'type': 'LineString', 'coordinates': [[lon, lat] for _, lat, lon in PONTOS]}}]}
OUT.write_text(json.dumps(fc, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
print(f'{OUT.name}: {len(PONTOS)} pontos')
