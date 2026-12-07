/**
 * Relatório lado a lado: referência × motor × diferença (16 cenários).
 * Uso: npm run relatorio:a5  → grava tests/ref/relatorio_a5.md
 */
import { writeFileSync } from 'node:fs';
import tabela from './ref/rosa_tabela_secao6.json';
import valores from './ref/rosa_ref_valores.json';
import { CONFIG_A5_PADRAO, procedimentoReferencia, simularA5 } from '../training';

const f = (v: number, d = 1) => v.toFixed(d).replace('.', ',');
const linhas = ['| Cenário | X | Tabela (ref.) | Ref. sem arred. | Motor | Dif. motor − tabela | Dif. motor − ref. | Gate ref. | Gate motor | Situação |',
  '|---|---|---|---|---|---|---|---|---|---|'];
let falhas = 0, maxDifRef = 0;
for (const c of tabela.cenarios)
  tabela.angulos.forEach((X, k) => {
    const ref = valores.find(v => v.n === c.n && v.R === c.R && v.off === X)!;
    const m = simularA5({ ...CONFIG_A5_PADRAO, n: c.n as 4 | 8, distanciaNm: c.R }, () => procedimentoReferencia(X, c.R));
    const dTab = m.separacaoMinimaNm - c.sep[k], dRef = m.separacaoMinimaNm - ref.sep;
    maxDifRef = Math.max(maxDifRef, Math.abs(dRef));
    const ok = Math.abs(dTab) <= 0.3 && m.noGate === c.gate;
    if (!ok) falhas++;
    linhas.push(`| ${c.n} anv ${c.R} NM | +${X}° | ${f(c.sep[k])} | ${f(ref.sep, 4)} | ${f(m.separacaoMinimaNm, 4)} | ${f(dTab, 4)} | ${f(dRef, 6)} | ${ref.gate}/${c.n} | ${m.noGate}/${c.n} | ${ok ? 'OK' : 'FALHA'} |`);
  });
const md = `# Relatório A5 — referência × motor\n\nGerado em ${new Date().toISOString()}.\n\n${linhas.join('\n')}\n\nFalhas: ${falhas}/16. Maior |motor − ref. sem arredondamento|: ${maxDifRef.toExponential(2)} NM.\n`;
writeFileSync(new URL('./ref/relatorio_a5.md', import.meta.url), md);
console.log(md);
