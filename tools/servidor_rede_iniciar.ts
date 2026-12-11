/** Entrada de `npm run servidor`: lê o ambiente (PORTA, HOST, RADAR_CHAVE, RADAR_PRIVADO) e sobe tools/servidor_rede.ts. */
import { networkInterfaces } from 'node:os';
import { iniciarServidor, local } from './servidor_rede';

const host = process.env.HOST ?? '127.0.0.1', porta = Number(process.env.PORTA ?? 8080), chave = process.env.RADAR_CHAVE || null, privado = process.env.RADAR_PRIVADO || null;
const { porta: p } = await iniciarServidor({ porta, host, chave, raiz: 'dist', privado });
console.log(`Radar APP/ACC — servidor de telas em rede na porta ${p} (${chave ? 'com chave' : 'sem chave: só este computador'})`);
if (privado) console.log(`  arquivos privados do órgão em /privado/ (RADAR_PRIVADO)${local(host) ? '' : ' — atenção: confira que há login na frente; sem ele, a rede lê os arquivos'}`);
const ips = local(host) ? ['127.0.0.1'] : Object.values(networkInterfaces()).flat().filter(i => i && i.family === 'IPv4' && !i.internal).map(i => i!.address);
for (const ip of ips) console.log(`  instrutor e setores: http://${ip}:${p}/`);
console.log('Ctrl+C encerra.');
// mantém o processo vivo sob o vite-node
setInterval(() => {}, 1 << 30);
