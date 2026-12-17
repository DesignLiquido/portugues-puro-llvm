import { PipelineResolucao } from '@designliquido/portugues-puro/resolvedor/pipeline-resolucao';
import { CompiladorLLVM } from '../fontes/compilador-llvm';

describe('Rotinas, Slots, Decisoras e Isole LLVM (Plano 03)', () => {
    it('emite função LLVM para rotina e chamada canônica passando ponteiro de slot', () => {
        const codigo = [
            'Rotina para que se duplique um número:',
            '  Adicione o número ao número.',
            '',
            'Atribua 5 para um número.',
            'Duplique o número.'
        ];

        const pipeline = new PipelineResolucao();
        const programa = pipeline.executar(codigo);
        const ir = new CompiladorLLVM().compilar(programa);

        expect(ir).toContain('define internal void @pp_rotina_1(ptr %0)');
        expect(ir).toContain('call void @pp_rotina_1(ptr');
        expect(ir).toContain('add i32');
    });

    it('emite função decisora retornando i1 para Diga sim/não', () => {
        const codigo = [
            'Função para que se determine se um número é positivo:',
            '  Diga sim.',
            '',
            'Escreva 1.'
        ];

        const pipeline = new PipelineResolucao();
        const programa = pipeline.executar(codigo);
        const ir = new CompiladorLLVM().compilar(programa);

        expect(ir).toContain('define internal i1 @pp_rotina_1(ptr %0)');
        expect(ir).toContain('ret i1 true');
    });
});
