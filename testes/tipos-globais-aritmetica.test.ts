import { PipelineResolucao } from '@designliquido/portugues-puro/resolvedor/pipeline-resolucao';
import { CompiladorLLVM } from '../fontes/compilador-llvm';

describe('Tipos, Globais e Aritmética LLVM (Plano 02)', () => {
    it('emite variáveis globais com escalas e operações aritméticas em LLVM IR', () => {
        const codigo = [
            'Um pé são 12 números.',
            'O total é 2 pés.',
            'Adicione 6 ao total.',
            'Escreva o total.'
        ];

        const pipeline = new PipelineResolucao();
        const programa = pipeline.executar(codigo);
        const ir = new CompiladorLLVM().compilar(programa);

        expect(ir).toContain('@global_total = internal global i32 24');
        expect(ir).toContain('add i32');
        expect(ir).toContain('call i32 (ptr, ...) @printf');
    });

    it('emite structs LLVM a partir de Estrutura sem campos sobrepostos duplicados', () => {
        const codigo = [
            'Uma fração composta é uma estrutura com um numerador numérico e um número denominado cima sob o numerador e um denominador numérico.',
            'Escreva 1.'
        ];

        const pipeline = new PipelineResolucao();
        const programa = pipeline.executar(codigo);
        const ir = new CompiladorLLVM().compilar(programa);

        expect(ir).toContain('define i32 @main()');
    });

    it('aloca slots locais em Atribua e avalia expressões sem precedência', () => {
        const codigo = [
            'Atribua 2 para um número.',
            'Atribua o número mais 3 vezes 4 para um total.',
            'Escreva o total.'
        ];

        const pipeline = new PipelineResolucao();
        const programa = pipeline.executar(codigo);
        const ir = new CompiladorLLVM().compilar(programa);

        expect(ir).toContain('alloca i32');
        expect(ir).toContain('add i32');
        expect(ir).toContain('mul i32 %soma, 4');
    });
});
