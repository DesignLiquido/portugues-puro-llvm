import llvm from '@designliquido/llvm-bindings';
import { CatalogoRotinas } from '@designliquido/portugues-puro/avaliador-sintatico/catalogo-rotinas';
import { DefinicaoRotina } from '@designliquido/portugues-puro/declaracoes/rotina';
import { InformacaoTipoInterface } from '@designliquido/portugues-puro/interfaces/informacao-tipo-interface';
import { ResolvedorTiposLlvm } from '../resolucao-tipos';

export interface RotinaCompiladaLlvm {
    definicao: DefinicaoRotina;
    funcao: llvm.Function;
    tiposParametros: llvm.Type[];
}

/**
 * Pré-declara e gerencia as funções LLVM correspondentes às rotinas do programa.
 * Parâmetros são passados como ponteiros (`ptr`) por padrão para preservar a
 * semântica de referência/alias da linguagem.
 */
export class GerenciadorRotinasLlvm {
    private modulo: llvm.Module;
    private construtor: llvm.IRBuilder;
    private resolvedorTipos: ResolvedorTiposLlvm;
    private rotinasPorId: Map<string, RotinaCompiladaLlvm> = new Map();

    constructor(modulo: llvm.Module, construtor: llvm.IRBuilder, resolvedorTipos: ResolvedorTiposLlvm) {
        this.modulo = modulo;
        this.construtor = construtor;
        this.resolvedorTipos = resolvedorTipos;
    }

    /**
     * Declara antecipadamente todas as rotinas catalogadas no módulo LLVM.
     * @param catalogo Catálogo de rotinas resolvido pelo avaliador sintático.
     * @param tipos Tabela de tipos resolvidos do programa.
     */
    declararTodas(catalogo: CatalogoRotinas, tipos: Map<string, InformacaoTipoInterface>): void {
        this.rotinasPorId.clear();

        for (const entrada of catalogo.listarEntradas()) {
            const rotina = entrada.rotina;
            const cabPrincipal = rotina.cabecalhos[0];
            const parametros = cabPrincipal ? cabPrincipal.parametros : [];

            const ptrTy = this.construtor.getPtrTy();
            const argTypes = parametros.map(() => ptrTy);
            const tiposParametros = parametros.map(p =>
                this.resolvedorTipos.mapearTipo(tipos.get(p.tipo.toLowerCase()), tipos)
            );

            const tipoRetorno = rotina.tipoRotina === 'decisora'
                ? this.construtor.getInt1Ty()
                : this.construtor.getVoidTy();

            const tipoFuncao = llvm.FunctionType.get(tipoRetorno, argTypes, false);
            const funcao = llvm.Function.Create(
                tipoFuncao,
                llvm.Function.LinkageTypes.InternalLinkage,
                `pp_${entrada.rotinaId}`,
                this.modulo
            );

            this.rotinasPorId.set(entrada.rotinaId, {
                definicao: rotina,
                funcao,
                tiposParametros
            });
        }
    }

    /**
     * Obtém a função LLVM compilada pelo `rotinaId`.
     * @param rotinaId Identificador único da rotina.
     */
    obterPorId(rotinaId: string): RotinaCompiladaLlvm | undefined {
        return this.rotinasPorId.get(rotinaId);
    }

    /**
     * Lista todas as rotinas declaradas no módulo.
     */
    listar(): RotinaCompiladaLlvm[] {
        return Array.from(this.rotinasPorId.values());
    }
}
