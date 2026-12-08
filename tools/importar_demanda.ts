/**
 * Linha de comando: CSV do VRA/SIROS (ANAC) → perfil de demanda em JSON (taxas por hora e mistura, sem
 * indicativos). O CSV original fica fora do Git (regra de documentos); o perfil agregado pode ir para data/.
 *
 *   npx vite-node tools/importar_demanda.ts -- <arquivo.csv> [--dia 1] [--ini 10] [--fim 12] [--fuso 0] [--saida perfil.json]
 *
 * --dia: 0 = domingo … 6 = sábado, "todos" para não filtrar. --fuso: fuso dos horários do arquivo (UTC = 0,
 * Brasília = -3) — conferir no dicionário de dados da ANAC. Ver docs/demanda.md.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { basename } from 'node:path';
import { perfilDemanda } from '../core/demanda';

const args = process.argv.slice(2).filter(a => a !== '--');
const arq = args.find(a => !a.startsWith('--') && !/^-?\d+$/.test(a) && a !== 'todos');
const opt = (k: string) => { const i = args.indexOf(`--${k}`); return i >= 0 ? args[i + 1] : undefined; };
if (!arq) { console.error('uso: importar_demanda.ts <arquivo.csv> [--dia 1] [--ini 10] [--fim 12] [--fuso 0] [--saida x.json]'); process.exit(1); }

const buf = readFileSync(arq);
let texto = new TextDecoder('utf-8').decode(buf);
if (texto.includes('�')) texto = new TextDecoder('windows-1252').decode(buf);
const dia = opt('dia');
const p = perfilDemanda(texto, {
  fonte: `${basename(arq)}, importado em ${new Date().toISOString().slice(0, 10)}`,
  diaSemana: dia === undefined ? 1 : dia === 'todos' ? null : Number(dia),
  horaIni: Number(opt('ini') ?? 10), horaFim: Number(opt('fim') ?? 12), fusoH: Number(opt('fuso') ?? 0),
});
const json = JSON.stringify(p, null, 1) + '\n';
const saida = opt('saida');
if (saida) writeFileSync(saida, json); else process.stdout.write(json);
for (const a of p.avisos) console.error('aviso:', a);
