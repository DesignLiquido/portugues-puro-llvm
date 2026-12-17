import llvm from '@designliquido/llvm-bindings';
import { PipelineResolucao } from '@designliquido/portugues-puro/resolvedor/pipeline-resolucao';
import { CompiladorLLVM } from '../fontes/compilador-llvm';
import { ResolvedorTiposLlvm } from '../fontes/resolucao-tipos';

describe('Controle de Fluxo e Estruturas LLVM (Plano 04)', () => {
    it('emite blocos básicos para Se e Itere com Pare', () => {
        const codigo = [
            'Atribua 0 para um contador.',
            'Itere.',
            '  Adicione 1 ao contador.',
            '  Se o contador for maior ou igual a 3, pare.',
            'Reitere.',
            'Escreva o contador.'
        ];

        const pipeline = new PipelineResolucao();
        const programa = pipeline.executar(codigo);
        const ir = new CompiladorLLVM().compilar(programa);

        expect(ir).toContain('laco.inicio:');
        expect(ir).toContain('icmp sge i32');
        expect(ir).toContain('br i1');
        expect(ir).toContain('br label %laco.fim');
    });

    it('emite chamada de decisora dentro de Se', () => {
        const codigo = [
            'Função para que se determine se um número é positivo:',
            '  Se o número for maior do que 0, diga sim.',
            '  Diga não.',
            '',
            'Atribua 5 para um número.',
            'Se o número não for positivo, escreva 0.'
        ];

        const pipeline = new PipelineResolucao();
        const programa = pipeline.executar(codigo);
        const ir = new CompiladorLLVM().compilar(programa);

        expect(ir).toContain('call i1 @pp_rotina_1(ptr');
        expect(ir).toContain('xor i1 %decisao, true');
    });

    it('resolve índice físico de campo sobreposto (sob) em Estrutura', () => {
        const codigo = [
            'Uma fração composta é uma estrutura com um número denominado numerador e um número denominado cima sob o numerador e um número denominado denominador.',
            'Escreva 1.'
        ];

        const pipeline = new PipelineResolucao();
        const programa = pipeline.executar(codigo);
        const contexto = new llvm.LLVMContext();
        const construtor = new llvm.IRBuilder(contexto);
        const resolvedor = new ResolvedorTiposLlvm(contexto, construtor);

        const info = programa.tipos.get('fração composta')!;
        const idxNumerador = resolvedor.obterIndiceETipoCampo(info, 'numerador', programa.tipos);
        const idxCima = resolvedor.obterIndiceETipoCampo(info, 'cima', programa.tipos);
        const idxDenom = resolvedor.obterIndiceETipoCampo(info, 'denominador', programa.tipos);

        expect(idxNumerador?.indice).toBe(0);
        expect(idxCima?.indice).toBe(0);
        expect(idxDenom?.indice).toBe(1);
    });
});
