"""Verificação das fronteiras laterais e superiores da variante AIP (docs/setorizacao_aip.md, "Análise das fronteiras").
Uso: python3 -I tools/verificar_fronteiras_aip.py data/variantes/aip_vigente.geojson
Grade de 2 NM dentro da união lateral de cada órgão: pontos sem setor e sobreposições por nível; vértices quase coincidentes."""
import json, math, itertools, collections, sys
F=[f for f in json.load(open(sys.argv[1]))['features'] if 'complemento' not in f['properties']['nome']]
def pip(x,y,poly):
    c=False
    for (x1,y1),(x2,y2) in zip(poly,poly[1:]):
        if (y1>y)!=(y2>y) and x<(x2-x1)*(y-y1)/(y2-y1)+x1: c=not c
    return c
P=[(f['properties'],f['geometry']['coordinates'][0]) for f in F]
def piso_aip(p): return p.get('piso_aip_ft',p['piso_ft'])
# 1) vertices próximos mas diferentes (frestas/sobreposições finas)
V=collections.defaultdict(set)
for p,c in P:
    for v in c[:-1]: V[tuple(v)].add(p['nome'])
vs=list(V)
quase=[]
for a,b in itertools.combinations(vs,2):
    dlat=(a[1]-b[1])*60; dlon=(a[0]-b[0])*60*math.cos(math.radians(a[1]))
    d=math.hypot(dlat,dlon)
    if 0<d<0.5: quase.append((round(d,3),a,b,sorted(V[a]),sorted(V[b])))
print('== Vértices a menos de 0,5 NM sem coincidir:',len(quase))
for q in sorted(quase): print(' ',q[0],'NM',q[3],'x',q[4],q[1],q[2])
# 2) grade lateral por grupo e nível
def grade(grupo, alts, passo=1/60*2):
    sel=[(p,c) for p,c in P if p['orgao'].startswith(grupo)]
    xs=[v[0] for _,c in sel for v in c]; ys=[v[1] for _,c in sel for v in c]
    out={}
    for alt in alts:
        cob=collections.Counter(); sobre=collections.Counter(); vaz=0; tot=0
        y=min(ys)
        while y<=max(ys):
            x=min(xs)
            while x<=max(xs):
                dentro_env=any(pip(x,y,c) for _,c in sel)
                if dentro_env:
                    tot+=1
                    h=[p['nome'] for p,c in sel if piso_aip(p)<=alt<p['teto_ft'] and pip(x,y,c)]
                    if not h: vaz+=1
                    if len(h)>1: sobre[tuple(sorted(h))]+=1
                x+=passo
            y+=passo
        out[alt]=(tot,vaz,sobre)
    return out
for g,alts in (('APP-SP',[5600,8000,11000,14000,20000,24000]),('APP-RJ',[1500,6600,8000,13000,20000,24000]),('ACC-CW',[10000,30000]),('ACC-BS',[10000,30000,40000])):
    print('==',g,'(grade de 2 NM dentro da união lateral; piso = o PUBLICADO)')
    for alt,(tot,vaz,sobre) in grade(g,alts).items():
        print(f'  {alt:>6} ft: pontos {tot}, sem setor {vaz} ({100*vaz/max(tot,1):.0f}%)', '| sobreposições:', dict(sobre.most_common(6)))
