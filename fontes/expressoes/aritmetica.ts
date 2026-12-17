import llvm from '@designliquido/llvm-bindings';
import { AcessoPossessivo } from '@designliquido/portugues-puro/construtos/acesso-possessivo';
import { Binario } from '@designliquido/portugues-puro/construtos/binario';
import { Construto } from '@designliquido/portugues-puro/construtos/construto';
import { FracaoLiteral } from '@designliquido/portugues-puro/construtos/fracao-literal';
import { Literal } from '@designliquido/portugues-puro/construtos/literal';
import { QuantidadeComUnidade } from '@designliquido/portugues-puro/construtos/quantidade-com-unidade';
import { ReferenciaContexto } from '@designliquido/portugues-puro/construtos/referencia-contexto';
import { TalComo } from '@designliquido/portugues-puro/construtos/tal-como';
import { Unario } from '@designliquido/portugues-puro/construtos/unario';
import { InformacaoTipoInterface } from '@designliquido/portugues-puro/interfaces/informacao-tipo-interface';
import { GerenciadorGlobaisLlvm } from '../globais';
import { ResolvedorTiposLlvm } from '../resolucao-tipos';

export interface EnderecoCampoLlvm {
    ptr: llvm.Value;
    tipoCampo: llvm.Type;
    nomeTipoCampo?: string;
}

/**
 * Baixa expressões literais, unidades com escala, unários, binários
 * (sem precedência, avaliados da esquerda para a direita), acessos possessivos
 * (`GEP`), coerções `TalComo` e referências de variáveis para `llvm.Value`.
 */
export class CompiladorExpressoesLlvm {
    private construtor: llvm.IRBuilder;
    private globais: GerenciadorGlobaisLlvm;
    private tipos: Map<string, InformacaoTipoInterface>;
    private resolvedorTipos?: ResolvedorTiposLlvm;
    private obterSlotLocal: (nome: string) => { ptr: llvm.Value; tipo: llvm.Type; nomeTipo?: string } | undefined;

    constructor(
        construtor: llvm.IRBuilder,
        globais: GerenciadorGlobaisLlvm,
        tipos: Map<string, InformacaoTipoInterface>,
        obterSlotLocal: (nome: string) => { ptr: llvm.Value; tipo: llvm.Type; nomeTipo?: string } | undefined,
        resolvedorTipos?: ResolvedorTiposLlvm
    ) {
        this.construtor = construtor;
        this.globais = globais;
        this.tipos = tipos;
        this.obterSlotLocal = obterSlotLocal;
        this.resolvedorTipos = resolvedorTipos;
    }

    /**
     * Resolve o ponteiro (`GEP`) de um `AcessoPossessivo` para leitura ou escrita.
     * @param acesso Expressão possessiva (`o x desta caixa`).
     */
    resolverEnderecoPossessivo(acesso: AcessoPossessivo): EnderecoCampoLlvm | undefined {
        if (!this.resolvedorTipos) return undefined;

        let donoPtr: llvm.Value | undefined;
        let nomeTipoDono: string | undefined;

        if (acesso.dono instanceof ReferenciaContexto) {
            const nomeDono = acesso.dono.nome.toLowerCase();
            const local = this.obterSlotLocal(nomeDono);
            if (local) {
                donoPtr = local.ptr;
                nomeTipoDono = local.nomeTipo ?? nomeDono;
            } else {
                const gvInfo = this.globais.obterComTipo(nomeDono);
                if (gvInfo) {
                    donoPtr = gvInfo.gv;
                    nomeTipoDono = gvInfo.nomeTipo;
                }
            }
        } else if (acesso.dono instanceof AcessoPossessivo) {
            const pai = this.resolverEnderecoPossessivo(acesso.dono);
            if (pai) {
                donoPtr = pai.tipoCampo instanceof llvm.PointerType
                    ? this.construtor.CreateLoad(pai.tipoCampo, pai.ptr, 'dono_ptr')
                    : pai.ptr;
                nomeTipoDono = pai.nomeTipoCampo;
            }
        }

        if (!donoPtr || !nomeTipoDono) return undefined;
        const infoDono = this.tipos.get(nomeTipoDono.toLowerCase());
        if (!infoDono) return undefined;

        const campoInfo = this.resolvedorTipos.obterIndiceETipoCampo(infoDono, acesso.campo, this.tipos);
        if (!campoInfo) return undefined;

        const structLlvm = this.resolvedorTipos.mapearTipo(infoDono, this.tipos);
        const gep = this.construtor.CreateInBoundsGEP(
            structLlvm,
            donoPtr,
            [this.construtor.getInt32(0), this.construtor.getInt32(campoInfo.indice)],
            `gep_${acesso.campo.replace(/\s+/g, '_')}`
        );

        const campoAst = infoDono.campos?.find(c => c.nome.toLowerCase() === acesso.campo.toLowerCase());
        const nomeTipoCampo = (campoAst?.tipo ?? campoAst?.nome.split(/\s+/)[0])?.toLowerCase();

        return {
            ptr: gep,
            tipoCampo: campoInfo.tipo,
            nomeTipoCampo
        };
    }

    /**
     * Avalia um construto da AST e retorna o `llvm.Value` correspondente.
     * @param construto Expressão da AST a ser baixada para LLVM IR.
     */
    emitir(construto: Construto): llvm.Value {
        if (construto instanceof Literal) {
            if (typeof construto.valor === 'number') {
                return this.construtor.getInt32(Math.trunc(construto.valor));
            }
            if (typeof construto.valor === 'boolean') {
                return this.construtor.getInt1(construto.valor);
            }
            if (typeof construto.valor === 'string') {
                return this.construtor.CreateGlobalStringPtr(construto.valor, 'str_lit');
            }
            return llvm.ConstantPointerNull.get(this.construtor.getPtrTy());
        }

        if (construto instanceof FracaoLiteral) {
            const quociente = construto.denominador !== 0 ? Math.trunc(construto.numerador / construto.denominador) : 0;
            return this.construtor.getInt32(quociente);
        }

        if (construto instanceof QuantidadeComUnidade) {
            const base = this.emitir(construto.valor);
            const unidade = construto.unidade.toLowerCase();
            const info = this.tipos.get(unidade)
                ?? Array.from(this.tipos.values()).find(t => t.plural === unidade);
            const escala = info?.razaoDeEscala ? Math.trunc(info.razaoDeEscala.numerador / info.razaoDeEscala.denominador) : 1;
            if (escala === 1) return base;
            return this.construtor.CreateMul(base, this.construtor.getInt32(escala), 'escala');
        }

        if (construto instanceof Unario) {
            const operando = this.emitir(construto.operando);
            return this.construtor.CreateNeg(operando, 'neg');
        }

        if (construto instanceof Binario) {
            const esq = this.emitir(construto.esquerda);
            const dir = this.emitir(construto.direita);
            switch (construto.operador) {
                case 'mais': return this.construtor.CreateAdd(esq, dir, 'soma');
                case 'menos': return this.construtor.CreateSub(esq, dir, 'sub');
                case 'vezes': return this.construtor.CreateMul(esq, dir, 'mul');
                case 'dividido por': return this.construtor.CreateSDiv(esq, dir, 'div');
                default: return esq;
            }
        }

        if (construto instanceof AcessoPossessivo) {
            const end = this.resolverEnderecoPossessivo(construto);
            if (end) {
                return this.construtor.CreateLoad(end.tipoCampo, end.ptr, `campo_${construto.campo.replace(/\s+/g, '_')}`);
            }
            return this.construtor.getInt32(0);
        }

        if (construto instanceof TalComo) {
            const val = this.emitir(construto.valor);
            if (this.resolvedorTipos) {
                const alvoInfo = this.tipos.get(construto.tipo.toLowerCase());
                const tipoAlvo = this.resolvedorTipos.mapearTipo(alvoInfo, this.tipos);
                if (val.getType() instanceof llvm.IntegerType && tipoAlvo instanceof llvm.IntegerType) {
                    return this.construtor.CreateSExtOrTrunc(val, tipoAlvo, 'tal_como');
                }
                if (val.getType() instanceof llvm.IntegerType && tipoAlvo instanceof llvm.PointerType) {
                    return this.construtor.CreateIntToPtr(val, tipoAlvo, 'tal_como_ptr');
                }
                if (val.getType() instanceof llvm.PointerType && tipoAlvo instanceof llvm.IntegerType) {
                    return this.construtor.CreatePtrToInt(val, tipoAlvo, 'tal_como_int');
                }
            }
            return val;
        }

        if (construto instanceof ReferenciaContexto) {
            const nome = construto.nome.toLowerCase();
            const local = this.obterSlotLocal(nome);
            if (local) {
                return this.construtor.CreateLoad(local.tipo, local.ptr, `val_${nome}`);
            }
            const gv = this.globais.obter(nome);
            if (gv) {
                return this.construtor.CreateLoad(gv.getValueType(), gv, `gval_${nome}`);
            }
        }

        return this.construtor.getInt32(0);
    }
}
