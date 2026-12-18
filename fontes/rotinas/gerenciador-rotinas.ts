import llvm from '@designliquido/llvm-bindings';
import { CatalogoRotinas } from '@designliquido/portugues-puro/avaliador-sintatico/catalogo-rotinas';
import { DefinicaoRotina } from '@designliquido/portugues-puro/declaracoes/rotina';
import { InformacaoTipoInterface } from '@designliquido/portugues-puro/interfaces/informacao-tipo-interface';
import { ResolvedorTiposLlvm } from '../resolucao-tipos';

export interface RotinaCompiladaLlvm {
    definicao: DefinicaoRotina;
    funcao: llvm.Function;
    tiposParametros: llvm.Type[];
    nomeExportado?: string;
}

/**
 * Converte o cabeçalho de uma rotina em identificador C válido para exportação em DLL/SO.
 * @param textoCabecalho Texto original do cabeçalho da rotina.
 * @param fallbackId Identificador interno de reserva.
 */
export function nomeSimboloExportado(textoCabecalho: string, fallbackId: string): string {
    const semPrefixo = textoCabecalho
        .replace(/^(rotina|função|procedimento)\s+para\s+que\s+se\s+(determine\s+se\s+)?/i, '')
        .replace(/[:;]+$/, '')
        .trim();

    const normalizado = semPrefixo
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '');

    if (!normalizado) return `pp_${fallbackId}`;
    return /^[0-9]/.test(normalizado) ? `pp_${normalizado}` : normalizado;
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
     * @param bibliotecaDinamica Quando `true`, exporta rotinas com `ExternalLinkage` e nomes C.
     * @param ehWindows Indica se o alvo usa ABI Windows (`dllexport`).
     */
    declararTodas(
        catalogo: CatalogoRotinas,
        tipos: Map<string, InformacaoTipoInterface>,
        bibliotecaDinamica = false,
        ehWindows = false
    ): void {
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
            const nomeSimbolo = bibliotecaDinamica
                ? nomeSimboloExportado(cabPrincipal?.texto ?? '', entrada.rotinaId)
                : `pp_${entrada.rotinaId}`;
            const linkage = bibliotecaDinamica
                ? llvm.Function.LinkageTypes.ExternalLinkage
                : llvm.Function.LinkageTypes.InternalLinkage;

            const funcao = llvm.Function.Create(
                tipoFuncao,
                linkage,
                nomeSimbolo,
                this.modulo
            );

            this.rotinasPorId.set(entrada.rotinaId, {
                definicao: rotina,
                funcao,
                tiposParametros,
                nomeExportado: bibliotecaDinamica ? nomeSimbolo : undefined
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
