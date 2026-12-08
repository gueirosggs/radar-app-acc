#!/usr/bin/env python3
"""
Extrai do OpenAP (pacote Python openap 2.6.2, https://github.com/junzis/openap) o subconjunto de dados
de desempenho usado pelo simulador: variáveis WRAP (opt/min/max) e limites do arquivo de aeronave
(ceiling, vmo, mmo) dos tipos do cenário.

LICENÇA DOS DADOS: a pasta openap/data é GPL-3.0 (o código do pacote é LGPL-3.0). O arquivo gerado
(public/openap/wrap.json) é obra derivada desses dados e segue GPL-3.0; o texto da licença vai junto em
public/openap/LICENSE. Unidades mantidas como no WRAP: m/s, km, m/s vertical.

Uso:  python3 tools/gerar_openap.py <pasta openap/data>   (ex.: pip download openap==2.6.2 e descompactar)
Só biblioteca padrão; o YAML dos tipos é lido por linha (campos simples de primeiro nível).
"""
import json, shutil, sys
from pathlib import Path

# tipo do cenário → arquivo WRAP / arquivo de aeronave. E195 usa o WRAP do E190 (sinônimo do próprio OpenAP,
# mesma família). AT76 e C208 NÃO entram: o OpenAP mapeia AT76 → e190 (jato), o que não representa um
# turboélice; esses tipos usam o perfil genérico documentado em core/desempenho.ts.
TIPOS = {'A320': ('a320', 'a320'), 'B738': ('b738', 'b738'), 'E195': ('e190', 'e195'), 'A321': ('a321', 'a321'),
         'B763': ('b763', 'b763'), 'B77W': ('b77w', 'b77w'), 'A332': ('a332', 'a332')}

def wrap(p: Path):
    out = {}
    for ln in p.read_text().splitlines()[1:]:
        c = ln.split()
        if len(c) < 7: continue
        # colunas: variable, phase, name (várias palavras), opt, min, max, model, parameters
        var, opt, mn, mx = c[0], float(c[-5]), float(c[-4]), float(c[-3])
        out[var] = {'opt': opt, 'min': mn, 'max': mx}
    return out

def aeronave(p: Path):
    d = {}
    for ln in p.read_text().splitlines():
        k, _, v = ln.partition(':')
        if k in ('aircraft', 'ceiling', 'vmo', 'mmo'):
            v = v.strip(); d[k] = v if k == 'aircraft' else float(v)
    return d

def main(raiz: str):
    r = Path(raiz)
    dados = {'fonte': 'OpenAP 2.6.2 (Sun, Ellerbroek, Hoekstra; https://github.com/junzis/openap), pasta data/wrap e data/aircraft',
             'licenca': 'GPL-3.0 (dados do OpenAP); ver public/openap/LICENSE',
             'unidades': 'WRAP: velocidade m/s, altitude/distância km, razão vertical m/s; ceiling m; vmo kt; mmo Mach',
             'tipos': {}}
    for tipo, (w, a) in TIPOS.items():
        dados['tipos'][tipo] = {'wrap': w, 'aeronave': aeronave(r / 'aircraft' / f'{a}.yml'), 'var': wrap(r / 'wrap' / f'{w}.txt')}
    dst = Path(__file__).resolve().parent.parent / 'public' / 'openap'
    dst.mkdir(parents=True, exist_ok=True)
    (dst / 'wrap.json').write_text(json.dumps(dados, ensure_ascii=False, indent=1) + '\n')
    shutil.copyfile(r / 'LICENSE', dst / 'LICENSE')
    print(f'{len(TIPOS)} tipos → {dst / "wrap.json"}')

if __name__ == '__main__':
    main(sys.argv[1] if len(sys.argv) > 1 else 'openap/data')
