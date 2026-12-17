import { PipelineResolucao } from '@designliquido/portugues-puro/resolvedor/pipeline-resolucao';
import { CompiladorLLVM } from '../fontes/compilador-llvm';
import { comandoCompilarExecutavel, resolverCadeiaFerramentas } from '../fontes/cadeia-ferramentas';

describe('CompiladorLLVM e Cadeia de Ferramentas (Plano 01)', () => {
    it('gera LLVM IR válido para Escreva com literal de texto', () => {
        const pipeline = new PipelineResolucao();
        const programa = pipeline.executar(['Escreva "Olá, mundo!".']);

        const compilador = new CompiladorLLVM();
        const ir = compilador.compilar(programa);

        expect(ir).toContain('define i32 @main()');
        expect(ir).toContain('declare i32 @printf(ptr, ...)');
        expect(ir).toContain('Ol\\C3\\A1, mundo!');
        expect(ir).toContain('ret i32 0');
    });

    it('monta comando de compilação para executável nativo', () => {
        const cadeia = resolverCadeiaFerramentas({ alvo: 'linux-x64', existeNoPath: () => false });
        const [programa, args] = comandoCompilarExecutavel(cadeia, 'saida.ll', 'saida');
        expect(programa).toBe('clang');
        expect(args).toContain('saida.ll');
        expect(args).toContain('-o');
        expect(args).toContain('saida');
    });

    it('usa wsl clang com caminhos convertidos quando alvo é linux-x64 no Windows', () => {
        const cadeia = resolverCadeiaFerramentas({
            alvo: 'linux-x64',
            existeNoPath: (p) => p === 'wsl'
        });
        const [programa, args] = comandoCompilarExecutavel(cadeia, 'D:\\temp\\prog.ll', 'D:\\temp\\prog', ['D:\\temp\\runtime_pp.c']);
        if (process.platform === 'win32') {
            expect(programa).toBe('wsl');
            expect(args).toEqual(['clang', '/mnt/d/temp/prog.ll', '/mnt/d/temp/runtime_pp.c', '-o', '/mnt/d/temp/prog']);
        }
    });
});
