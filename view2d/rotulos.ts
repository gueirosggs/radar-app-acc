/**
 * Rótulos do mapa que o controlador pode ocultar (redução de poluição visual, "declutter").
 * Fica sempre na tela: alvos, etiquetas das aeronaves, contornos dos setores, pistas e eixo da final,
 * indicador de norte e o aviso de protótipo. Só os textos do mapa de fundo são opcionais.
 * Fonte do princípio: FAA AC 25-11A (tela poluída = excesso de símbolos e de informação desnecessária
 * à tarefa); FAA CAMI, cartas configuráveis pelo usuário: o que é mínimo não pode ser ocultado
 * (rosap.ntl.bts.gov, dot 64926). Conferir edição vigente.
 */
export interface Rotulos {
  setores: boolean;     // nome dos setores, APP e ACC
  niveis: boolean;      // faixa de níveis e frequência abaixo do nome
  aerodromos: boolean;  // indicador ICAO dos aeródromos
  aneis: boolean;       // números dos anéis de distância
}

export const ROTULOS_TODOS: Rotulos = { setores: true, niveis: true, aerodromos: true, aneis: true };
export const ROTULOS_ESSENCIAL: Rotulos = { setores: false, niveis: false, aerodromos: false, aneis: false };
export const ROTULOS_NOMES: Record<keyof Rotulos, string> = {
  setores: 'setores/órgãos', niveis: 'níveis e frequência', aerodromos: 'aeródromos', aneis: 'números dos anéis',
};
export const CHAVE_ROTULOS = 'radar.rotulos.v1';

/** Lê a escolha salva; valor ausente ou inválido volta ao padrão (tudo visível). */
export function lerRotulos(armazem: Pick<Storage, 'getItem'> | null): Rotulos {
  try {
    const o = JSON.parse(armazem?.getItem(CHAVE_ROTULOS) ?? 'null');
    if (!o || typeof o !== 'object') return { ...ROTULOS_TODOS };
    const r = { ...ROTULOS_TODOS };
    for (const k of Object.keys(r) as (keyof Rotulos)[]) if (typeof o[k] === 'boolean') r[k] = o[k];
    return r;
  } catch { return { ...ROTULOS_TODOS }; }
}

export function salvarRotulos(armazem: Pick<Storage, 'setItem'> | null, r: Rotulos) {
  try { armazem?.setItem(CHAVE_ROTULOS, JSON.stringify(r)); } catch { /* armazenamento bloqueado: segue só na sessão */ }
}

/** Todos ocultos = modo "só essencial". */
export const soEssencial = (r: Rotulos) => (Object.keys(r) as (keyof Rotulos)[]).every(k => !r[k]);
