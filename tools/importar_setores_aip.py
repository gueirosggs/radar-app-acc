"""Importa setores da AIP Brasil ENR 2.1 (eAIP AISWEB/DECEA, público) para data/variantes/aip_vigente.geojson.

Uso:  python3 -I tools/importar_setores_aip.py <ENR 2.1 em texto> [edição] [vigência]
  O texto vem da página https://aisweb.decea.mil.br/eaip/<edição>/eAIP/ENR%202.1-pt-BR.html
  (salvar o HTML e converter para texto, uma célula por linha; ex.: `lynx -dump` ou o leitor do navegador).
  O HTML/texto bruto NÃO vai para o repositório (só a geometria derivada, com citação).

Regras de importação (decisões de projeto, documentadas em docs/setorizacao_aip.md):
  - Lados retos entre os vértices publicados (os setores importados não têm arcos nem trechos de fronteira).
  - Setores "F" (ex.: TMA-SP 02F) e alternativas sobrepostas (FIR Brasília 07A/07B, que repartem o 07) ficam
    FORA: são configurações alternativas da mesma área; o significado exato está "a conferir" com o órgão.
  - Frequências: NÃO são importadas. Cada setor novo recebe uma FICTÍCIA em data/frequencias_ilustrativas.json
    (canal de 25 kHz em 118,000–136,975 MHz, sem 121,500, sem repetir as fictícias já usadas e EVITANDO qualquer
    frequência que apareça no texto do ENR 2.1 lido, para não confundir com a publicada).
  - Piso das TMAs (5500 FT AMSL, 6500 FT AMSL...): abaixo dele há CTRs (AIP AD 2.17), não importadas. Para o
    simulador não entregar a final ao ACC, o setor da TMA vai ao solo (piso_ft 0) e o piso publicado fica em
    `piso_aip_ft`. Exceções: setores com piso em FL (TMA-SP 06/13, FL135) mantêm o piso publicado.
  - Setores da mesma TMA se sobrepõem lateralmente com pisos iguais (ex.: TMA-SP 07 e 09/10, ambos a partir de
    5500 FT). Leitura adotada: o setor de teto mais baixo é o "embutido" e tem prioridade
    (prioridade = 60 + (25000 − teto)/1000). A CONFERIR com o MODOP/carta do órgão.
  - UNL = 60000 ft (mesmo teto dos volumes do ACC já existentes); GND/SFC = 0.
"""
import json, pathlib, re, sys

RAIZ = pathlib.Path(__file__).resolve().parent.parent
SAIDA = RAIZ / 'data' / 'variantes' / 'aip_vigente.geojson'
ORG = {'TMA São Paulo': ('APP-SP', 60), 'TMA Rio de Janeiro': ('APP-RJ', 60),
       'FIR Curitiba': ('ACC-CW', 10), 'FIR Brasília': ('ACC-BS', 10)}
EXCLUIR = {('FIR Brasília', '07A'), ('FIR Brasília', '07B')}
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
    Escolhe o pareamento que dá o caminho mais curto a partir do vértice anterior (o outro faz zigue-zague)."""
    def troca(m):
        a1, a2, o1, o2 = m.groups()
        ant = COORD.findall(texto[:m.start()])
        if not ant: return f'{a1} {o1} - {a2} {o2}'
        la0 = _grau(''.join(ant[-1][:3]) + 'S'); lo0 = _grau(''.join(ant[-1][3:]) + 'W')
        def comp(p): return sum(abs(_grau(x) - y) for x, y in zip(p, (la0, lo0)))
        d1 = comp((a1, o1)) + abs(_grau(a1) - _grau(a2)) + abs(_grau(o1) - _grau(o2))
        d2 = comp((a1, o2))
        return f'{a1} {o1} - {a2} {o2}' if d1 < d2 else f'{a1} {o2} - {a2} {o1}'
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
        yield m.group(1), m.group(2), pts, lims, resto

def dentro(pts):
    return any(CAIXA[0] <= la <= CAIXA[1] and CAIXA[2] <= lo <= CAIXA[3] for lo, la in pts)

TEXTO = ['']
FREQ_TXT = re.compile(r'\b(1[1-3]\d\.\d{2,3})\s*MHZ')
ARQ_FREQ = RAIZ / 'data' / 'frequencias_ilustrativas.json'

def atribuir_frequencias(orgaos, reais):
    """Completa data/frequencias_ilustrativas.json (fictícias) para os setores novos; não altera as existentes."""
    dados = json.loads(ARQ_FREQ.read_text())
    fr = dados['frequencias']
    reais_k = {round(float(x) * 1000) for x in reais}
    usados = {round(float(v.replace(',', '.')) * 1000) for v in fr.values()} | reais_k | {121500}
    # canais "deslocados" (…,0X5 terminando em 5/0 alternados) a partir de 118,025; passo 0,175 MHz espalha na faixa
    k = 118025
    for o in orgaos:
        if o in fr: continue
        while k in usados or k > 136975: k = 118025 + (k - 118025 + 175) % (136975 - 118025)
        fr[o] = f'{k // 1000},{k % 1000:03d}'; usados.add(k)
    ARQ_FREQ.write_text(json.dumps(dados, ensure_ascii=False, indent=2) + '\n')

def main():
    if len(sys.argv) < 2: sys.exit(__doc__)
    ed = sys.argv[2] if len(sys.argv) > 2 else 'A 23-2026'
    vig = sys.argv[3] if len(sys.argv) > 3 else '2026-11-26'
    fonte = f'AIP Brasil ENR 2.1 (eAIP AISWEB/DECEA), AIRAC {ed}, vigente {vig} — conferir edição vigente'
    feats = []
    TEXTO[0] = pathlib.Path(sys.argv[1]).read_text()
    for fir, sec, pts, lims, resto in setores(TEXTO[0].split('\n')):
        if sec.endswith('F') or (fir, sec) in EXCLUIR: continue
        if fir.startswith('FIR') and not dentro(pts): continue
        if resto: raise SystemExit(f'{fir} {sec}: trecho não reconhecido (arco/fronteira?): {resto[:80]}')
        if len(pts) < 3: raise SystemExit(f'{fir} {sec}: poucos vértices')
        orgao, prio = ORG[fir]
        teto, piso = pes(lims[0]), pes(lims[1])
        if fir.startswith('TMA'): prio = 60 + round((25000 - teto) / 1000)
        props = dict(nome=f'{orgao} {sec}', orgao=f'{orgao} {sec}', piso_ft=piso, teto_ft=teto, fonte=fonte,
                     vigencia=vig, prioridade=prio, ilustrativo=False, setor_aip=f'{fir} SECT {sec}',
                     limites_aip=f'{lims[0]} / {lims[1]}')
        if fir.startswith('TMA') and 'FT' in lims[1]:
            props.update(piso_ft=0, piso_aip_ft=piso,
                         a_conferir='abaixo do piso publicado há CTR (AD 2.17), não importada; setor estendido ao solo no simulador')
        if pts[0] != pts[-1]: pts.append(pts[0])
        feats.append({'type': 'Feature', 'properties': props, 'geometry': {'type': 'Polygon', 'coordinates': [pts]}})
    atribuir_frequencias([f['properties']['orgao'] for f in feats], set(FREQ_TXT.findall(TEXTO[0])))
    SAIDA.write_text(json.dumps({'type': 'FeatureCollection', 'fonte': fonte, 'features': feats}, ensure_ascii=False, separators=(',', ':')))
    print(len(feats), 'setores em', SAIDA)
    for f in feats: print(' ', f['properties']['nome'], f['properties']['limites_aip'])

if __name__ == '__main__':
    main()
