import llvm from '@designliquido/llvm-bindings';
import { ProgramaResolvidoInterface } from '@designliquido/portugues-puro/fontes/interfaces/programa-resolvido-interface';
import { ALVOS, AlvoCompilacao, alvoPadrao } from './alvos';

export interface OpcoesCompilacaoLlvm {
    nomeModulo?: string;
    alvo?: AlvoCompilacao;
}

/**
 * Compilador responsável por converter um `ProgramaResolvidoInterface`
 * (produzido pelo núcleo `@designliquido/portugues-puro`) em módulo LLVM IR.
 */
export class CompiladorLLVM {
    private contexto: llvm.LLVMContext;
    private modulo: llvm.Module;
    private construtor: llvm.IRBuilder;

    constructor(opcoes: OpcoesCompilacaoLlvm = {}) {
        const alvo = opcoes.alvo ?? alvoPadrao();
        this.contexto = new llvm.LLVMContext();
        this.modulo = new llvm.Module(opcoes.nomeModulo ?? 'portugues_puro', this.contexto);
        this.modulo.setTargetTriple(alvo.triple);
        this.construtor = new llvm.IRBuilder(this.contexto);
    }

    /**
     * Compila um programa já resolvido pelas pré-passagens de `@designliquido/portugues-puro`
     * e retorna a representação textual em LLVM IR.
     * @param programa Programa resolvido contendo AST, tipos, globais, catálogo e externas.
     */
    compilar(programa: ProgramaResolvidoInterface): string {
        if (programa.erros.length > 0) {
            throw new Error(`Erros encontrados antes da geração LLVM:\n${programa.erros.join('\n')}`);
        }

        const tipoInt32 = this.construtor.getInt32Ty();
        const tipoFuncaoMain = llvm.FunctionType.get(tipoInt32, [], false);
        const funcaoMain = llvm.Function.Create(
            tipoFuncaoMain,
            llvm.Function.LinkageTypes.ExternalLinkage,
            'main',
            this.modulo
        );

        const blocoEntrada = llvm.BasicBlock.Create(this.contexto, 'entrada', funcaoMain);
        this.construtor.SetInsertPoint(blocoEntrada);
        this.construtor.CreateRet(this.construtor.getInt32(0));

        return this.modulo.print();
    }
}

export { ALVOS, AlvoCompilacao, alvoPadrao };
