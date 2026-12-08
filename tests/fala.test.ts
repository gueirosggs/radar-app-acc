import { describe, it, expect } from 'vitest';
import { Simulacao } from '../core/cenario';
import { roteiro } from '../core/roteiro';
import { executar } from '../core/comandos';
import { digitos, indicativoFalado, pedidoNivel, pedidoFala } from '../core/fala';
import { Distribuidor, montarEstado, receberFalado } from '../core/pseudopiloto';
import { metricasRoteiro } from '../assessment/metricas_roteiro';

describe('fala dos pedidos do piloto na estação do pseudopiloto', () => {
  it('frase escrita e forma falada (algarismo por algarismo, "meia", alfabeto fonético)', () => {
    expect(digitos('360')).toBe('três meia zero');
    expect(indicativoFalado('SIM104')).toBe('Sierra India Mike um zero quatro');
    const f = pedidoNivel('ACC-CW', 'SIM104', 39000, 'turbulência');
    expect(f.texto).toBe('Centro Curitiba, SIM104, solicita nível 390, turbulência');
    expect(f.falado).toContain('solicita nível três nove zero');
    expect(pedidoFala('ACC-CW', 'SIM104', { tipo: 'desvio', lado: 'D', graus: 20 }, 'formação').texto).toBe('Centro Curitiba, SIM104, solicita desvio 20 graus à direita, formação');
    expect(pedidoFala('ACC-CW', 'SIM104', { tipo: 'desvio', lado: 'E', graus: 15 }, 'formação').falado).toContain('desvio um cinco graus à esquerda');
    expect(pedidoFala('APP-SP', 'SIM104', { tipo: 'direto', fixo: 'GSP3' }, 'economia').falado).toContain('solicita direto Golf Sierra Papa três, economia');
    expect(pedidoFala(null, 'SIM104', { tipo: 'descida' }, 'perfil').texto).toBe('Controle, SIM104, solicita descida, perfil');
  });

  it('pedido pronto aparece na estação; o controlador só "ouve" depois do Falado; resposta conta da fala', () => {
    const r = roteiro('FO-06-3')!, s = new Simulacao({ roteiro: r, seed: 1, operador: r.console }), dist = new Distribuidor(2);
    let falado: { id: string; nivel: number; tS: number } | null = null, n = 0;
    for (let k = 0; k < 900; k++) {
      s.passo1s();
      const e = montarEstado(s, dist), it = e.itens.find(i => i.pedido?.resumo.startsWith('FL'));
      if (it && !falado) {
        // antes da fala: nada na linha do tempo do controlador (só nota de sistema para o instrutor)
        expect(s.log.lista('coordenacao').some(x => x.dados?.evidencia === 'pedido_piloto')).toBe(false);
        // instrução antes da fala não conta como atendimento
        const outra = e.posicoes.find(p => p !== it.posicao)!;
        if (it.posicao !== 'EXC') expect(receberFalado(s, e, { tipo: 'falado', posicao: outra, id: it.id, pedido: it.pedido!.n, n: ++n })).toMatchObject({ ok: false });
        expect(receberFalado(s, e, { tipo: 'falado', posicao: it.posicao === 'EXC' ? 'P1' : it.posicao, id: it.id, pedido: it.pedido!.n, n: ++n })).toMatchObject({ ok: true });
        falado = { id: it.id, nivel: Number(it.pedido!.resumo.slice(2)) * 100, tS: s.tS };
      }
      if (falado && s.tS === falado.tS + 20) executar(s, `${falado.id} N${falado.nivel / 100}`, null, 'ACC-CW');
    }
    expect(falado).not.toBeNull();
    const ev = s.log.lista('coordenacao').find(x => x.dados?.evidencia === 'pedido_piloto')!;
    expect(ev.texto).toContain('solicita nível');
    const m = metricasRoteiro(s)!;
    expect(m.pedidosFalados).toBeGreaterThanOrEqual(1);
    expect(m.pedidosAtendidos).toBe(1);
    expect(m.respostaMediaS).toBe(20);
    expect(montarEstado(s, dist).itens.find(i => i.id === falado!.id)?.pedido ?? null).toBeNull();
  });
});
