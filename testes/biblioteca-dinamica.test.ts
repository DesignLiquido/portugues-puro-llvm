import { PipelineResolucao } from '@designliquido/portugues-puro/resolvedor/pipeline-resolucao';
import { ALVOS, CompiladorLLVM } from '../fontes/compilador-llvm';
import { comandoCompilarExecutavel, resolverCadeiaFerramentas } from '../fontes/cadeia-ferramentas';
import { nomeSimboloExportado } from '../fontes/rotinas/gerenciador-rotinas';

describe('Compilação como Biblioteca Dinâmica (DLL / SO / ABI C)', () => {
    it('converte cabeçalhos de rotina em nomes de símbolos C válidos', () => {
        expect(nomeSimboloExportado('Rotina para que se duplique um número:', 'rotina_1')).toBe('duplique_um_numero');
        expect(nomeSimboloExportado('Função para que se determine se um número é positivo:', 'rotina_2')).toBe('um_numero_e_positivo');
    });

    it('emite funções exportadas com ExternalLinkage e sem @main no modo bibliotecaDinamica (Windows)', () => {
        const codigo = [
            'Rotina para que se duplique um número:',
            '  Adicione o número ao número.'
        ];
        const programa = new PipelineResolucao().executar(codigo);
        const ir = new CompiladorLLVM({
            alvo: ALVOS['windows-x64'],
            bibliotecaDinamica: true
        }).compilar(programa);

        expect(ir).toContain('define void @duplique_um_numero(ptr %0)');
        expect(ir).not.toContain('define i32 @main()');
    });

    it('emite funções com ExternalLinkage e flags -shared -fPIC para Linux .so', () => {
        const codigo = [
            'Rotina para que se duplique um número:',
            '  Adicione o número ao número.'
        ];
        const programa = new PipelineResolucao().executar(codigo);
        const ir = new CompiladorLLVM({
            alvo: ALVOS['linux-x64'],
            bibliotecaDinamica: true
        }).compilar(programa);

        expect(ir).toContain('define void @duplique_um_numero(ptr %0)');
        expect(ir).not.toContain('define i32 @main()');

        const cadeia = resolverCadeiaFerramentas({ alvo: 'linux-x64', existeNoPath: (p) => p === 'wsl' });
        const [prog, args] = comandoCompilarExecutavel(cadeia, 'bib.ll', 'libbib.so', [], true);
        if (process.platform === 'win32') {
            expect(prog).toBe('wsl');
            expect(args).toContain('-shared');
            expect(args).toContain('-fPIC');
        }
    });
});
