import { PipelineResolucao } from '@designliquido/portugues-puro/resolvedor/pipeline-resolucao';
import { CompiladorLLVM } from '../fontes/compilador-llvm';

describe('AcessoPossessivo (GEP) e TalComo LLVM', () => {
    it('emite CreateStructGEP para leitura e escrita de campo de estrutura global', () => {
        const codigo = [
            'Um ponto é uma estrutura com um número denominado x e um número denominado y.',
            'A origem é um ponto.',
            'Atribua 10 para o y desta origem.',
            'Escreva o y desta origem.'
        ];

        const pipeline = new PipelineResolucao();
        const programa = pipeline.executar(codigo);
        const ir = new CompiladorLLVM().compilar(programa);

        expect(ir).toContain('getelementptr inbounds (%struct.ponto');
        expect(ir).toContain('store i32 10');
        expect(ir).toContain('load i32');
    });

    it('emite trunc/sext para TalComo entre tipos inteiros distintos', () => {
        const codigo = [
            'Atribua 65 para um número.',
            'Escreva o número tal como um byte.'
        ];

        const pipeline = new PipelineResolucao();
        const programa = pipeline.executar(codigo);
        const ir = new CompiladorLLVM().compilar(programa);

        expect(ir).toContain('trunc i32');
    });
});
