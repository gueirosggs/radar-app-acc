// Ponto de entrada do Vite. A interface (ui/, view2d/, view3d/) será definida pelo prompt principal.
import { CONFIG_A5_PADRAO, procedimentoReferencia, simularA5 } from './training';

const r = simularA5({ ...CONFIG_A5_PADRAO, n: 4, distanciaNm: 50 }, () => procedimentoReferencia(30, 50));
document.querySelector('#app')!.textContent =
  `A5 (4 anv, 50 NM, +30°): separação mínima ${r.separacaoMinimaNm.toFixed(1)} NM, gate ${r.noGate}/${r.total}`;
