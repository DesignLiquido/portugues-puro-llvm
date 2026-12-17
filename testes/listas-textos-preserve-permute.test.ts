import { PipelineResolucao } from '@designliquido/portugues-puro/resolvedor/pipeline-resolucao';
import { CompiladorLLVM } from '../fontes/compilador-llvm';

describe('Listas, Textos, Preserve e Permute LLVM', () => {
    it('emite chamadas de runtime para Crie, Acrescente e Limpe', () => {
        const codigo = [
            'Um item é uma estrutura com um número denominado valor.',
            'Uns itens são uma lista de itens.',
            'Crie os itens.',
            'Limpe os itens.'
        ];

        const pipeline = new PipelineResolucao();
        const programa = pipeline.executar(codigo);
        const ir = new CompiladorLLVM().compilar(programa);

        expect(ir).toContain('call ptr @pp_lista_criar(i32 0)');
        expect(ir).toContain('call void @pp_lista_limpar(ptr');
    });

    it('emite load/alloca/store para Preserve e troca para Permute', () => {
        const codigo = [
            'Rotina para que se teste um número e um segundo número:',
            '  Preserve o número.',
            '  Permute o número com o segundo número.',
            '',
            'Atribua 1 para um x.',
            'Atribua 2 para um y.',
            'Teste o x e o y.'
        ];

        const pipeline = new PipelineResolucao();
        const programa = pipeline.executar(codigo);
        const ir = new CompiladorLLVM().compilar(programa);

        expect(ir).toContain('alloca i32');
        expect(ir).toContain('iso_val_');
        expect(ir).toContain('perm_a');
        expect(ir).toContain('perm_b');
    });
});
