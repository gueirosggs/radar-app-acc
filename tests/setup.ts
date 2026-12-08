/** Setup do Vitest: carrega os dados do OpenAP do disco (na página eles vêm por fetch, fora do pacote). */
import { readFileSync } from 'node:fs';
import { ProvedorOpenAP, definirDesempenhoPadrao, type DadosOpenAP } from '../core/desempenho';
definirDesempenhoPadrao(new ProvedorOpenAP(JSON.parse(readFileSync(new URL('../public/openap/wrap.json', import.meta.url), 'utf8')) as DadosOpenAP));
