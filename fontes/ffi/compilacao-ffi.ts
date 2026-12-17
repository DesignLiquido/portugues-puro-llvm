import llvm from '@designliquido/llvm-bindings';
import { ReferenciaContexto } from '@designliquido/portugues-puro/construtos/referencia-contexto';
import { Processe } from '@designliquido/portugues-puro/declaracoes/processe';
import { EntradaExternaInterface } from '@designliquido/portugues-puro/interfaces/entrada-externa-interface';
import { CompiladorExpressoesLlvm } from '../expressoes/aritmetica';

export type ResolvedorSimboloExterno = (biblioteca: string, funcao: string) => string | undefined;

export type TipoParametroFfi = 'ptr' | 'i32' | 'i16' | 'i8';

export interface AssinaturaFfiExterna {
    paramTipos: TipoParametroFfi[];
    retornoTipo?: 'ptr' | 'i32';
}

export type ResolvedorAssinaturaFfi = (biblioteca: string, funcao: string) => AssinaturaFfiExterna | undefined;

/**
 * Gerencia declarações externas (`DLL's`) e chamadas diretas/indiretas `Processe` em LLVM IR.
 */
export class CompiladorFfiLlvm {
    private modulo: llvm.Module;
    private construtor: llvm.IRBuilder;
    private resolvedorSimbolo?: ResolvedorSimboloExterno;
    private resolvedorAssinatura?: ResolvedorAssinaturaFfi;
    private funcoesExternas: Map<string, { fn: llvm.Function; paramTypes: llvm.Type[] }> = new Map();

    constructor(
        modulo: llvm.Module,
        construtor: llvm.IRBuilder,
        resolvedorSimbolo?: ResolvedorSimboloExterno,
        resolvedorAssinatura?: ResolvedorAssinaturaFfi
    ) {
        this.modulo = modulo;
        this.construtor = construtor;
        this.resolvedorSimbolo = resolvedorSimbolo;
        this.resolvedorAssinatura = resolvedorAssinatura;
    }

    private mapearTipoFfi(tipo: TipoParametroFfi): llvm.Type {
        switch (tipo) {
            case 'ptr': return this.construtor.getPtrTy();
            case 'i8': return this.construtor.getInt8Ty();
            case 'i16': return this.construtor.getInt16Ty();
            default: return this.construtor.getInt32Ty();
        }
    }

    /**
     * Pré-declara funções externas quando já possuem assinatura explícita; as demais
     * são declaradas sob demanda no ponto de chamada preservando tipos reais (`ptr` vs `i32`).
     * @param externas Lista de entradas externas (`DLL's`).
     */
    declararExternas(externas: EntradaExternaInterface[]): void {
        this.funcoesExternas.clear();

        for (const ext of externas) {
            const assinatura = this.resolvedorAssinatura?.(ext.biblioteca, ext.funcao);
            if (!assinatura) continue;

            const nomeSimbolo = this.resolvedorSimbolo?.(ext.biblioteca, ext.funcao) ?? ext.funcao;
            if (this.funcoesExternas.has(nomeSimbolo)) continue;

            const paramTypes = assinatura.paramTipos.map(t => this.mapearTipoFfi(t));
            const retType = assinatura.retornoTipo === 'ptr' ? this.construtor.getPtrTy() : this.construtor.getInt32Ty();
            const fnType = llvm.FunctionType.get(retType, paramTypes, false);
            const fn = llvm.Function.Create(
                fnType,
                llvm.Function.LinkageTypes.ExternalLinkage,
                nomeSimbolo,
                this.modulo
            );
            this.funcoesExternas.set(nomeSimbolo, { fn, paramTypes });
            if (nomeSimbolo !== ext.funcao) {
                this.funcoesExternas.set(ext.funcao, { fn, paramTypes });
            }
        }
    }

    /**
     * Compila uma declaração `Processe` (chamada externa direta ou indireta via ponteiro).
     * @param decl Declaração `Processe` da AST.
     * @param expressoes Compilador de expressões.
     * @param gravarDestino Callback para armazenar o valor de retorno no destino.
     */
    compilarProcesse(
        decl: Processe,
        expressoes: CompiladorExpressoesLlvm,
        gravarDestino: (nomeDestino: string, valor: llvm.Value) => void
    ): void {
        const args = decl.argumentos.map(arg => expressoes.emitir(arg));
        let retorno: llvm.Value | undefined;

        if (decl.funcao) {
            const nomeSimbolo = this.resolvedorSimbolo?.(decl.biblioteca ?? '', decl.funcao) ?? decl.funcao;
            let entrada = this.funcoesExternas.get(nomeSimbolo) ?? this.funcoesExternas.get(decl.funcao);
            if (!entrada) {
                const i32 = this.construtor.getInt32Ty();
                const paramTypes = args.map(a => a.getType());
                const fnType = llvm.FunctionType.get(i32, paramTypes, false);
                const fn = llvm.Function.Create(
                    fnType,
                    llvm.Function.LinkageTypes.ExternalLinkage,
                    nomeSimbolo,
                    this.modulo
                );
                entrada = { fn, paramTypes };
                this.funcoesExternas.set(nomeSimbolo, entrada);
                if (nomeSimbolo !== decl.funcao) {
                    this.funcoesExternas.set(decl.funcao, entrada);
                }
            }
            const argsConvertidos = args.map((arg, idx) => {
                const esperado = entrada.paramTypes[idx];
                if (arg.getType() instanceof llvm.PointerType && esperado instanceof llvm.IntegerType) {
                    return this.construtor.CreatePtrToInt(arg, esperado, 'ffi_p2i');
                }
                if (arg.getType() instanceof llvm.IntegerType && esperado instanceof llvm.PointerType) {
                    return this.construtor.CreateIntToPtr(arg, esperado, 'ffi_i2p');
                }
                return arg;
            });
            retorno = this.construtor.CreateCall(entrada.fn, argsConvertidos, `ffi_${decl.funcao}`);
        } else if (decl.ponteiro) {
            const fnPtr = expressoes.emitir(decl.ponteiro);
            const i32 = this.construtor.getInt32Ty();
            const fnType = llvm.FunctionType.get(i32, args.map(a => a.getType()), false);
            retorno = this.construtor.CreateCall(fnType, fnPtr, args, 'ffi_indireto');
        }

        if (retorno && decl.destino instanceof ReferenciaContexto) {
            gravarDestino(decl.destino.nome.toLowerCase(), retorno);
        }
    }
}
