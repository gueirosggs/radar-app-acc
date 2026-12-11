"""Importa setores da AIP Brasil ENR 2.1 (eAIP AISWEB/DECEA, público) para data/variantes/aip_vigente.geojson.

Uso:  python3 -I tools/importar_setores_aip.py <ENR 2.1 em texto> [edição] [vigência]
  O texto vem da página https://aisweb.decea.mil.br/eaip/<edição>/eAIP/ENR%202.1-pt-BR.html
  (salvar o HTML e converter para texto, uma célula por linha; ex.: `lynx -dump` ou o leitor do navegador).
  O HTML/texto bruto NÃO vai para o repositório (só a geometria derivada, com citação).

Regras de importação (decisões de projeto, documentadas em docs/setorizacao_aip.md):
  - Lados retos entre os vértices publicados (os setores importados não têm arcos nem trechos de fronteira).
  - Setores "F" que repetem a área de outro setor (TMA-SP 02F/03F, FIR Curitiba 06F/18F: 100% da área já coberta)
    e alternativas sobrepostas (FIR Brasília 07A/07B, que repartem o 07) ficam FORA: são configurações alternativas.
  - Exceção, FRACOES: TMA-RJ 03F e 04F cobrem área que nenhum outro setor cobre (≈ 83%; só o 02 sobrepõe ≈ 17%).
    Entram como fração do setor de mesmo número (mesma frequência PRI na AIP; MOP do APP-RJ 2026/01, setorização,
    figs. 4 e 5: nessa área o T-3 vai até o FL120 e o T-4 fica acima). O 03F não ganha complemento: acima dele
    está o 04F (SEM_COMPLEMENTO). Conferir edição vigente.
  - Frequências: as PUBLICADAS (decisão do idealizador, 09/12/2026) vão para data/frequencias_aip.json; regra de
    escolha em `escolher_frequencias`. As outras variantes continuam com as fictícias.
  - Piso das TMAs (5500 FT AMSL, 6500 FT AMSL...): abaixo dele há CTRs (AIP AD 2.17), não importadas. Para o
    simulador não entregar a final ao ACC, o setor da TMA vai ao solo (piso_ft 0) e o piso publicado fica em
    `piso_aip_ft`. Exceções: setores com piso em FL (TMA-SP 06/13, FL135) mantêm o piso publicado.
  - Setores da mesma TMA se sobrepõem lateralmente com pisos iguais (ex.: TMA-SP 07 e 09/10, ambos a partir de
    5500 FT). Leitura adotada: o setor de teto mais baixo é o "embutido" e tem prioridade
    (prioridade = 60 + (25000 − teto)/1000). A CONFERIR com o MODOP/carta do órgão.
  - Envelope da TMA ("Rio de Janeiro 1 TMA", "São Paulo 1 TMA" = união dos setores, com teto próprio, ex.: FL245).
    Onde nenhum setor publicado cobre a coluna até o teto da TMA (ex.: sobre SBRJ acima do FL070), o espaço continua
    sendo da TMA, não do ACC. O importador cria um volume "complemento" de cada setor da TMA, do teto do setor ao
    teto da TMA, do mesmo setor e com prioridade 20 (abaixo de qualquer setor publicado, acima do ACC). Qual setor
    responde ali NÃO está no ENR 2.1: a atribuição ao setor de baixo é do projeto, a conferir com o MODOP.
  - UNL = 60000 ft (mesmo teto dos volumes do ACC já existentes); GND/SFC = 0.
"""
import json, math, pathlib, re, sys

RAIZ = pathlib.Path(__file__).resolve().parent.parent
SAIDA = RAIZ / 'data' / 'variantes' / 'aip_vigente.geojson'
ORG = {'TMA São Paulo': ('APP-SP', 60), 'TMA Rio de Janeiro': ('APP-RJ', 60),
       'FIR Curitiba': ('ACC-CW', 10), 'FIR Brasília': ('ACC-BS', 10),
       # vizinhos que também cobrem a caixa (ES e oceano): entram para o tráfego não cair em "sem setor"
       'FIR Recife': ('ACC-RE', 10), 'FIR Atlântico': ('ACC-AO', 10)}
EXCLUIR = {('FIR Brasília', '07A'), ('FIR Brasília', '07B')}
# Setores "F" que não repetem área de outro setor: entram como fração do setor indicado (o órgão/console é o dono).
FRACOES = {('TMA Rio de Janeiro', '03F'): '03', ('TMA Rio de Janeiro', '04F'): '04'}
# Fração sem complemento de envelope: outra fração ocupa a camada de cima na mesma área (03F: o 04F, FL120–FL195).
SEM_COMPLEMENTO = {'TMA Rio de Janeiro SECT 03F', 'TMA Rio de Janeiro SECT 02'}
# Limites verticais do MOP no lugar dos publicados (decisão do idealizador, 11/12/2026): TMA-RJ SECT 02 = T-2 (SCR),
# mesma área e frequências; ENR 2.1: FL245 / 6500 FT AMSL; MOP do APP-RJ 2026/01 (fig. 3): 6500 FT (excl.) / 1000 FT.
# Acima do T-2 ficam o 03/03F e o 04F (T-3/T-4). Teto em 6500 → pela regra do embutido o 02 vence no corredor.
LIMITES_MOP = {('TMA Rio de Janeiro', '02'): ('6500 FT AMSL', '1000 FT AMSL')}
# área do simulador (mesma caixa dos volumes de ACC ilustrativos: 26°30'S–19°S, 49°30'W–40°30'W)
CAIXA = (-26.5, -19.0, -49.5, -40.5)
CAB = re.compile(r'\s*(' + '|'.join(ORG) + r') SECT (\w+)\s*$')
LIM = re.compile(r'^(FL\s?\d+|UNL|GND|SFC|\d+ FT( AMSL| AGL)?)$')
COORD = re.compile(r'(\d{2})(\d{2})(\d{2})S\s+(\d{3})(\d{2})(\d{2})W')

def pes(s):
    s = s.replace(' ', '')
    if s == 'UNL': return 60000
    if s in ('GND', 'SFC'): return 0
    if s.startswith('FL'): return int(s[2:]) * 100
    return int(re.match(r'\d+', s).group())

LAT, LON = r'\d{6}S', r'\d{7}W'
PAR_QUEBRADO = re.compile(rf'({LAT})\s+({LAT})\s+({LON})\s+({LON})')

def _grau(s):
    n = len(s) - 5
    return int(s[:n]) + int(s[n:n + 2]) / 60 + int(s[n + 2:n + 4]) / 3600

def desembaralhar(texto):
    """Na página (A 23-2026) dois vértices vieram em células cruzadas: "LAT1 LAT2 LON1 LON2" (FIR Brasília 02/03).
    Testa os 2 pareamentos × 2 ordens e fica com o caminho mais curto entre o vértice anterior e o seguinte
    (as outras opções fazem zigue-zague e sobrepõem setores vizinhos; ver docs/setorizacao_aip.md)."""
    todos = COORD.findall(texto)
    def g(c): return _grau(''.join(c[:3]) + 'S'), _grau(''.join(c[3:]) + 'W')
    def troca(m):
        a1, a2, o1, o2 = m.groups()
        ant = [g(c) for c in COORD.findall(texto[:m.start()])]
        seg = [g(c) for c in COORD.findall(texto[m.end():])] or [g(todos[0])] if todos else []
        p0 = ant[-1] if ant else None; p3 = seg[0] if seg else None
        def d(p, q): return 0 if p is None or q is None else math.hypot(p[0] - q[0], (p[1] - q[1]) * math.cos(math.radians(p[0])))
        opcoes = []
        for (x1, y1), (x2, y2) in (((a1, o1), (a2, o2)), ((a1, o2), (a2, o1))):
            for u, v in (((x1, y1), (x2, y2)), ((x2, y2), (x1, y1))):
                pu, pv = (_grau(u[0]), _grau(u[1])), (_grau(v[0]), _grau(v[1]))
                opcoes.append((d(p0, pu) + d(pu, pv) + d(pv, p3), f'{u[0]} {u[1]} - {v[0]} {v[1]}'))
        return min(opcoes)[1]
    return PAR_QUEBRADO.sub(troca, texto)

def setores(linhas):
    for i, l in enumerate(linhas):
        m = CAB.match(l)
        if not m: continue
        geo, j = [], i + 1
        while j < len(linhas) and not LIM.match(linhas[j].strip()):   # coordenadas podem ocupar várias linhas
            x = linhas[j].strip()
            if x and x != '|': geo.append(x)
            j += 1
        lims = []
        while j < len(linhas) and len(lims) < 2:
            if LIM.match(linhas[j].strip()): lims.append(linhas[j].strip())
            j += 1
        texto = desembaralhar(' '.join(geo))
        pts = [[round(-(int(d) + int(e) / 60 + int(f) / 3600), 5), round(-(int(a) + int(b) / 60 + int(c) / 3600), 5)]
               for a, b, c, d, e, f in COORD.findall(texto)]
        resto = COORD.sub('', texto).replace('-', '').strip()
        yield m.group(1), m.group(2), pts, lims, resto, freqs_bloco(linhas, i)

ENVELOPE = re.compile(r'^\s*(São Paulo|Rio de Janeiro) 1 TMA\s*$')
TMA_DE = {'São Paulo': 'TMA São Paulo', 'Rio de Janeiro': 'TMA Rio de Janeiro'}

def envelopes(linhas):
    """Teto do envelope de cada TMA ('X 1 TMA': união dos setores; primeiro limite após a lista)."""
    res = {}
    for i, l in enumerate(linhas):
        m = ENVELOPE.match(l)
        if not m: continue
        j = i + 1
        while j < len(linhas) and not LIM.match(linhas[j].strip()): j += 1
        res[TMA_DE[m.group(1)]] = linhas[j].strip()
    return res

def _pip(x, y, poly):
    c = False
    for (x1, y1), (x2, y2) in zip(poly, poly[1:] + poly[:1]):
        if (y1 > y) != (y2 > y) and x < (x2 - x1) * (y - y1) / (y2 - y1) + x1: c = not c
    return c

def dentro(pts):
    """O setor toca a caixa: vértice dentro dela OU algum ponto de uma grade de 0,25° da caixa dentro do setor
    (só o teste de vértice perdia setores grandes, ex.: FIR Recife 15, Atlântico 08, Brasília 12)."""
    if any(CAIXA[0] <= la <= CAIXA[1] and CAIXA[2] <= lo <= CAIXA[3] for lo, la in pts): return True
    grade = [(CAIXA[2] + i * 0.25, CAIXA[0] + j * 0.25) for i in range(int((CAIXA[3] - CAIXA[2]) / 0.25) + 1)
             for j in range(int((CAIXA[1] - CAIXA[0]) / 0.25) + 1)]
    return any(_pip(x, y, pts) for x, y in grade)

TEXTO = ['']
BRUTOS = {}
ARQ_FREQ = RAIZ / 'data' / 'frequencias_aip.json'
QUALQUER_SECT = re.compile(r'\s*(FIR|TMA|CTA|UTA|CTR) .* SECT \w+\s*$|^\s*união/union|^\s*CLASSE/CLASS|\bTMA\s*$')
FQ = re.compile(r'(\d{3}\.\d{2,3} MHZ|\d{4,5} KHZ) (PRI|SRY|EMERG)')

def freqs_bloco(linhas, i):
    """(indicativo, MHz, PRI/SRY/EMERG, é_FIS) do bloco do setor que começa na linha i (até o próximo setor/TMA).
    Na página, cada serviço vem como: indicativo PT, indicativo EN, idioma, horário, ["FIS"], frequências."""
    out, cs, fis, j = [], None, False, i + 1
    while j < len(linhas) and not QUALQUER_SECT.match(linhas[j]):
        x = linhas[j].strip(); f = FQ.search(x)
        if f: out.append((cs, f.group(1), f.group(2), fis))
        elif x.startswith('FIS'): fis = True
        elif x.startswith('POR'): fis = False
        elif x.isupper() and re.search(r'[A-Z]{3}', x) and not re.match(r'^(ENG|H24|DLY)', x): cs = x
        j += 1
    return out

def escolher_frequencias(brutos):
    """Frequência de cada setor, como publicada. Regras (a conferir, docs/setorizacao_aip.md):
    - PRI do indicativo de controle ("... CONTROL" no APP, "... CENTER" no ACC), fora as de FIS e METEORO.
    - Mais de uma PRI: todas, separadas por "/" (ACC com mais de uma estação/cobertura).
    - Sem PRI de controle: a SRY do setor, anotada em `_obs`."""
    res, obs = {}, {}
    for (fir, orgao), lst in brutos.items():
        ctl = [(f, t) for cs, f, t, fis in lst if cs and ('CONTROL' in cs or 'CENTER' in cs) and not fis]
        pri = [f for f, t in ctl if t == 'PRI']
        if not pri:
            pri = [f for f, t in ctl if t == 'SRY'][:1]; obs[orgao] = 'sem PRI de controle no ENR 2.1; usada a SRY'
        vhf = [f.split()[0].replace('.', ',') for f in pri if f.endswith('MHZ')]
        hf = [f.split()[0] for f in pri if f.endswith('KHZ')]
        # setor oceânico (FIR Atlântico) só tem HF: "HF 4669/5565/… kHz"
        res[orgao] = '/'.join(dict.fromkeys(vhf)) if vhf else ('HF ' + '/'.join(dict.fromkeys(hf)) + ' kHz' if hf else '')
        if not vhf and hf: obs.pop(orgao, None)
    return res, obs

def main():
    if len(sys.argv) < 2: sys.exit(__doc__)
    ed = sys.argv[2] if len(sys.argv) > 2 else 'A 23-2026'
    vig = sys.argv[3] if len(sys.argv) > 3 else '2026-11-26'
    fonte = f'AIP Brasil ENR 2.1 (eAIP AISWEB/DECEA), AIRAC {ed}, vigente {vig} — conferir edição vigente'
    feats = []
    TEXTO[0] = pathlib.Path(sys.argv[1]).read_text()
    BRUTOS.clear()
    for fir, sec, pts, lims, resto, fq in setores(TEXTO[0].split('\n')):
        if (fir, sec) in EXCLUIR or (sec.endswith('F') and (fir, sec) not in FRACOES): continue
        if fir.startswith('FIR') and not dentro(pts): continue
        if resto: raise SystemExit(f'{fir} {sec}: trecho não reconhecido (arco/fronteira?): {resto[:80]}')
        if len(pts) < 3: raise SystemExit(f'{fir} {sec}: poucos vértices')
        orgao, prio = ORG[fir]
        dono = FRACOES.get((fir, sec), sec)
        if dono == sec: BRUTOS[(fir, f'{orgao} {sec}')] = fq   # a fração usa a frequência do dono
        pub = lims
        if (fir, sec) in LIMITES_MOP: lims = LIMITES_MOP[(fir, sec)]
        teto, piso = pes(lims[0]), pes(lims[1])
        if fir.startswith('TMA'): prio = 60 + round((25000 - teto) / 1000)
        props = dict(nome=f'{orgao} {sec}', orgao=f'{orgao} {dono}', piso_ft=piso, teto_ft=teto, fonte=fonte,
                     vigencia=vig, prioridade=prio, ilustrativo=False, setor_aip=f'{fir} SECT {sec}',
                     limites_aip=f'{pub[0]} / {pub[1]}')
        if lims is not pub:
            props['limites_mop'] = f'{lims[0]} / {lims[1]} (MOP do APP-RJ 2026/01; decisão do idealizador, 11/12/2026)'
        if dono != sec:
            props['fracao_de'] = f'{orgao} {dono}'
        if fir.startswith('TMA') and 'FT' in lims[1]:
            props.update(piso_ft=0, piso_aip_ft=piso,
                         a_conferir='abaixo do piso publicado há CTR (AD 2.17), não importada; setor estendido ao solo no simulador')
        if pts[0] != pts[-1]: pts.append(pts[0])
        feats.append({'type': 'Feature', 'properties': props, 'geometry': {'type': 'Polygon', 'coordinates': [pts]}})
    fr, obs = escolher_frequencias(BRUTOS)
    ARQ_FREQ.write_text(json.dumps({'_aviso': 'Frequências PUBLICADAS na AIP (ENR 2.1), usadas no simulador por decisão do idealizador (09/12/2026). '
        'Só para treinamento; conferir edição vigente antes de qualquer uso.', '_fonte': fonte, '_obs': obs,
        'frequencias': fr}, ensure_ascii=False, indent=2) + '\n')
    env = envelopes(TEXTO[0].split('\n'))
    compl = []
    for f in feats:
        p = f['properties']; tma = p['setor_aip'].split(' SECT ')[0]
        if tma not in env: continue
        topo = pes(env[tma])
        if p['teto_ft'] < topo and p['setor_aip'] not in SEM_COMPLEMENTO:
            q = dict(p, nome=p['nome'] + ' (complemento)', piso_ft=p['teto_ft'], teto_ft=topo, prioridade=20,
                     limites_aip=f'{env[tma]} / {p["limites_aip"].split(" / ")[0]} (envelope da TMA)',
                     a_conferir=f'dentro da {tma} (envelope até {env[tma]}) sem setor publicado nesta camada; atribuído ao setor de baixo (projeto)')
            q.pop('piso_aip_ft', None)
            compl.append({'type': 'Feature', 'properties': q, 'geometry': f['geometry']})
    feats += compl
    SAIDA.write_text(json.dumps({'type': 'FeatureCollection', 'fonte': fonte, 'features': feats}, ensure_ascii=False, separators=(',', ':')))
    print(len(feats) - len(compl), 'setores +', len(compl), 'complementos de envelope', env, 'em', SAIDA)
    for f in compl: print(' ', f['properties']['nome'], f['properties']['limites_aip'])

if __name__ == '__main__':
    main()
