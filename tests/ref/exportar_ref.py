"""Exporta os valores NÃO arredondados da referência oficial, sem alterá-la.

Executa só a definição da função `run` de tests/ref/rosa_ref.py (o código antes do laço de
impressão) e grava tests/ref/rosa_ref_valores.json. Usado no relatório lado a lado.
"""
import json, pathlib
aqui = pathlib.Path(__file__).parent
src = (aqui / 'rosa_ref.py').read_text()
ns = {}
exec(src.split('\nfor n in')[0], ns)
out = [dict(n=n, R=R, off=off, sep=s, gate=g)
       for n in (4, 8) for R in (30, 50) for off in (10, 15, 20, 30)
       for s, g in [ns['run'](n, R, off)]]
(aqui / 'rosa_ref_valores.json').write_text(json.dumps(out, indent=1))
print(len(out), 'cenários exportados')
