import { PipelineResolucao } from '@designliquido/portugues-puro/resolvedor/pipeline-resolucao';
import { CompiladorLLVM } from '../fontes/compilador-llvm';

describe('FFI (DLLs / Processe) e Runtime de Listas/Textos (Plano 05)', () => {
    it('emite declaração externa e chamada Processe gravando retorno em global', () => {
        const codigo = [
            'Atribua 0 para um total.',
            'Processe "kernel32.dll" "MulDiv" com 2 e 3 e 1 retornando o total.'
        ];

        const pipeline = new PipelineResolucao();
        const programa = pipeline.executar(codigo);
        const ir = new CompiladorLLVM().compilar(programa);

        expect(ir).toContain('declare i32 @MulDiv(i32, i32, i32)');
        expect(ir).toContain('call i32 @MulDiv(i32 2, i32 3, i32 1)');
        expect(ir).toContain('store i32 %ffi_MulDiv, ptr %total');
    });

    it('declara protótipos de runtime para listas duplamente encadeadas e textos', () => {
        const pipeline = new PipelineResolucao();
        const programa = pipeline.executar(['Escreva "ok".']);
        const ir = new CompiladorLLVM().compilar(programa);

        expect(ir).toContain('declare void @pp_lista_acrescentar(ptr, ptr)');
        expect(ir).toContain('declare ptr @pp_texto_juntar(ptr, ptr)');
    });
});
