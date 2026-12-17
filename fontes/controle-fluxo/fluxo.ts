import llvm from '@designliquido/llvm-bindings';
import { ChamadaDecisor } from '@designliquido/portugues-puro/construtos/chamada-decisor';
import { Condicao } from '@designliquido/portugues-puro/construtos/condicao';
import { Construto } from '@designliquido/portugues-puro/construtos/construto';
import { Declaracao } from '@designliquido/portugues-puro/declaracoes/declaracao';
import { Itere, Pare, Reitere } from '@designliquido/portugues-puro/declaracoes/controle-fluxo';
import { Se } from '@designliquido/portugues-puro/declaracoes/se';
import { CompiladorExpressoesLlvm } from '../expressoes/aritmetica';
import { GerenciadorRotinasLlvm } from '../rotinas/gerenciador-rotinas';

export interface LacoAtivoLlvm {
    blocoInicio: llvm.BasicBlock;
    blocoFim: llvm.BasicBlock;
}

/**
 * Baixa declarações de controle de fluxo (`Se`, `Itere`, `Pare`, `Reitere`)
 * e expressões condicionais (`Condicao`, `ChamadaDecisor`) para blocos básicos LLVM.
 */
export class CompiladorFluxoLlvm {
    private contexto: llvm.LLVMContext;
    private construtor: llvm.IRBuilder;
    private rotinas: GerenciadorRotinasLlvm;
    private pilhaLacos: LacoAtivoLlvm[] = [];

    constructor(contexto: llvm.LLVMContext, construtor: llvm.IRBuilder, rotinas: GerenciadorRotinasLlvm) {
        this.contexto = contexto;
        this.construtor = construtor;
        this.rotinas = rotinas;
    }

    /**
     * Avalia uma condição da AST para um valor booleano LLVM (`i1`).
     * @param condicao Expressão condicional (`Condicao` ou `ChamadaDecisor`).
     * @param expressoes Compilador de expressões.
     * @param prepararArgumentos Função auxiliar para converter argumentos de chamada em ponteiros.
     */
    emitirCondicao(
        condicao: Construto,
        expressoes: CompiladorExpressoesLlvm,
        prepararArgumentos: (args: Construto[]) => llvm.Value[]
    ): llvm.Value {
        if (condicao instanceof ChamadaDecisor) {
            const alvo = condicao.chamadaCanonica ?? (condicao.candidatos[0] ? {
                rotinaId: condicao.candidatos[0].cabecalho.rotina.id,
                argumentos: condicao.candidatos[0].argumentos
            } : undefined);
            if (!alvo) return this.construtor.getInt1(false);

            const rotina = this.rotinas.obterPorId(alvo.rotinaId);
            if (!rotina) return this.construtor.getInt1(false);

            const args = prepararArgumentos(alvo.argumentos);
            const chamada = this.construtor.CreateCall(rotina.funcao, args, 'decisao');
            return condicao.negada
                ? this.construtor.CreateXor(chamada, this.construtor.getInt1(true), 'neg_dec')
                : chamada;
        }

        if (condicao instanceof Condicao) {
            const esq = expressoes.emitir(condicao.esquerda);
            const dir = condicao.direita ? expressoes.emitir(condicao.direita) : this.construtor.getInt32(0);

            let res: llvm.Value;
            switch (condicao.operador) {
                case 'igual': res = this.construtor.CreateICmpEQ(esq, dir, 'eq'); break;
                case 'diferente': res = this.construtor.CreateICmpNE(esq, dir, 'ne'); break;
                case 'menor': res = this.construtor.CreateICmpSLT(esq, dir, 'slt'); break;
                case 'maior': res = this.construtor.CreateICmpSGT(esq, dir, 'sgt'); break;
                case 'menorOuIgual': res = this.construtor.CreateICmpSLE(esq, dir, 'sle'); break;
                case 'maiorOuIgual': res = this.construtor.CreateICmpSGE(esq, dir, 'sge'); break;
                case 'ativo': res = this.construtor.CreateICmpNE(esq, this.construtor.getInt1(false), 'ativo'); break;
                case 'inativo': res = this.construtor.CreateICmpEQ(esq, this.construtor.getInt1(false), 'inativo'); break;
                case 'inexistente':
                    res = this.construtor.CreateICmpEQ(
                        esq,
                        llvm.ConstantPointerNull.get(this.construtor.getPtrTy()),
                        'nulo'
                    );
                    break;
                case 'entre': {
                    const sup = condicao.direitaFinal ? expressoes.emitir(condicao.direitaFinal) : dir;
                    const ge = this.construtor.CreateICmpSGE(esq, dir, 'ge');
                    const le = this.construtor.CreateICmpSLE(esq, sup, 'le');
                    res = this.construtor.CreateAnd(ge, le, 'entre');
                    break;
                }
                default:
                    res = this.construtor.getInt1(false);
            }

            return condicao.negada
                ? this.construtor.CreateXor(res, this.construtor.getInt1(true), 'neg_cond')
                : res;
        }

        return this.construtor.getInt1(false);
    }

    /**
     * Emite blocos básicos para `Se`.
     */
    compilarSe(
        declaracao: Se,
        expressoes: CompiladorExpressoesLlvm,
        prepararArgumentos: (args: Construto[]) => llvm.Value[],
        compilarBloco: (bloco: Declaracao[]) => void
    ): void {
        const funcaoAtual = this.construtor.GetInsertBlock().getParent();
        const cond = this.emitirCondicao(declaracao.condicao, expressoes, prepararArgumentos);

        const blocoEntao = llvm.BasicBlock.Create(this.contexto, 'se.entao', funcaoAtual);
        const blocoFim = llvm.BasicBlock.Create(this.contexto, 'se.fim', funcaoAtual);
        this.construtor.CreateCondBr(cond, blocoEntao, blocoFim);

        this.construtor.SetInsertPoint(blocoEntao);
        compilarBloco(declaracao.corpo);
        if (!this.construtor.GetInsertBlock().getTerminator()) {
            this.construtor.CreateBr(blocoFim);
        }

        this.construtor.SetInsertPoint(blocoFim);
    }

    /**
     * Marca o início de uma repetição (`Itere.`), criando `laco.inicio` e `laco.fim`.
     */
    compilarItere(_declaracao: Itere): void {
        const funcaoAtual = this.construtor.GetInsertBlock().getParent();
        const blocoInicio = llvm.BasicBlock.Create(this.contexto, 'laco.inicio', funcaoAtual);
        const blocoFim = llvm.BasicBlock.Create(this.contexto, 'laco.fim', funcaoAtual);

        this.construtor.CreateBr(blocoInicio);
        this.construtor.SetInsertPoint(blocoInicio);
        this.pilhaLacos.push({ blocoInicio, blocoFim });
    }

    /**
     * Emite salto incondicional para saída do laço atual (`Pare.`).
     */
    compilarPare(_declaracao: Pare): void {
        const laco = this.pilhaLacos[this.pilhaLacos.length - 1];
        if (laco) {
            this.construtor.CreateBr(laco.blocoFim);
            const funcaoAtual = this.construtor.GetInsertBlock().getParent();
            const blocoApos = llvm.BasicBlock.Create(this.contexto, 'apos.pare', funcaoAtual);
            this.construtor.SetInsertPoint(blocoApos);
        }
    }

    /**
     * Emite salto incondicional para o início do laço atual (`Reitere.`) e posiciona
     * o cursor em `laco.fim` para as declarações seguintes.
     */
    compilarReitere(_declaracao: Reitere): void {
        const laco = this.pilhaLacos.pop();
        if (laco) {
            if (!this.construtor.GetInsertBlock().getTerminator()) {
                this.construtor.CreateBr(laco.blocoInicio);
            }
            this.construtor.SetInsertPoint(laco.blocoFim);
        }
    }
}
