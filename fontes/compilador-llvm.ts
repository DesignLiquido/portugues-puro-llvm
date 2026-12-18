import llvm from '@designliquido/llvm-bindings';
import { AcessoPossessivo } from '@designliquido/portugues-puro/construtos/acesso-possessivo';
import { Construto } from '@designliquido/portugues-puro/construtos/construto';
import { ReferenciaContexto } from '@designliquido/portugues-puro/construtos/referencia-contexto';
import { Atribua } from '@designliquido/portugues-puro/declaracoes/atribua';
import { Chamada } from '@designliquido/portugues-puro/declaracoes/chamada';
import { Itere, Pare, Reitere, Retorne } from '@designliquido/portugues-puro/declaracoes/controle-fluxo';
import { Declaracao } from '@designliquido/portugues-puro/declaracoes/declaracao';
import { Diga } from '@designliquido/portugues-puro/declaracoes/diga';
import { Escreva } from '@designliquido/portugues-puro/declaracoes/escreva';
import { OperacaoAritmetica } from '@designliquido/portugues-puro/declaracoes/operacao-aritmetica';
import { Permute } from '@designliquido/portugues-puro/declaracoes/permute';
import { Preserve } from '@designliquido/portugues-puro/declaracoes/preserve';
import { Processe } from '@designliquido/portugues-puro/declaracoes/processe';
import { DefinicaoRotina } from '@designliquido/portugues-puro/declaracoes/rotina';
import { Se } from '@designliquido/portugues-puro/declaracoes/se';
import { ProgramaResolvidoInterface } from '@designliquido/portugues-puro/interfaces/programa-resolvido-interface';
import { ALVOS, AlvoCompilacao, alvoPadrao } from './alvos';
import { RuntimeListasTextosLlvm } from './bibliotecas/runtime-listas-textos';
import { CompiladorFluxoLlvm } from './controle-fluxo/fluxo';
import { CompiladorExpressoesLlvm } from './expressoes/aritmetica';
import { CompiladorFfiLlvm, ResolvedorSimboloExterno } from './ffi/compilacao-ffi';
import { GerenciadorGlobaisLlvm } from './globais';
import { BaixadorListasTextosLlvm } from './listas-textos/baixador-listas-textos';
import { ResolvedorTiposLlvm } from './resolucao-tipos';
import { GerenciadorRotinasLlvm, RotinaCompiladaLlvm } from './rotinas/gerenciador-rotinas';

export interface OpcoesCompilacaoLlvm {
    nomeModulo?: string;
    alvo?: AlvoCompilacao;
    ignorarErros?: boolean;
    bibliotecaDinamica?: boolean;
    resolvedorSimboloExterno?: ResolvedorSimboloExterno;
}

export interface SlotLocalLlvm {
    ptr: llvm.Value;
    tipo: llvm.Type;
    nomeTipo?: string;
}

/**
 * Compilador responsável por converter um `ProgramaResolvidoInterface`
 * (produzido pelo núcleo `@designliquido/portugues-puro`) em módulo LLVM IR.
 */
export class CompiladorLLVM {
    private contexto: llvm.LLVMContext;
    private modulo: llvm.Module;
    private construtor: llvm.IRBuilder;
    private resolvedorTipos: ResolvedorTiposLlvm;
    private globais: GerenciadorGlobaisLlvm;
    private rotinas: GerenciadorRotinasLlvm;
    private fluxo: CompiladorFluxoLlvm;
    private ffi: CompiladorFfiLlvm;
    private runtime: RuntimeListasTextosLlvm;
    private listasTextos: BaixadorListasTextosLlvm;
    private slotsLocais: Map<string, SlotLocalLlvm> = new Map();
    private funcaoPrintf?: llvm.Function;

    private ignorarErros: boolean;
    private bibliotecaDinamica: boolean;
    private alvo: AlvoCompilacao;

    constructor(opcoes: OpcoesCompilacaoLlvm = {}) {
        this.alvo = opcoes.alvo ?? alvoPadrao();
        this.ignorarErros = Boolean(opcoes.ignorarErros);
        this.bibliotecaDinamica = Boolean(opcoes.bibliotecaDinamica);
        this.contexto = new llvm.LLVMContext();
        this.modulo = new llvm.Module(opcoes.nomeModulo ?? 'portugues_puro', this.contexto);
        this.modulo.setTargetTriple(this.alvo.triple);
        this.construtor = new llvm.IRBuilder(this.contexto);
        this.resolvedorTipos = new ResolvedorTiposLlvm(this.contexto, this.construtor);
        this.globais = new GerenciadorGlobaisLlvm(this.modulo, this.construtor, this.resolvedorTipos);
        this.rotinas = new GerenciadorRotinasLlvm(this.modulo, this.construtor, this.resolvedorTipos);
        this.fluxo = new CompiladorFluxoLlvm(this.contexto, this.construtor, this.rotinas);
        this.ffi = new CompiladorFfiLlvm(this.modulo, this.construtor, opcoes.resolvedorSimboloExterno);
        this.runtime = new RuntimeListasTextosLlvm(this.contexto, this.modulo, this.construtor);
        this.listasTextos = new BaixadorListasTextosLlvm(this.modulo, this.construtor);
    }

    /**
     * Garante a declaração externa de `printf` no módulo LLVM.
     */
    private obterOuDeclararPrintf(): llvm.Function {
        if (this.funcaoPrintf) return this.funcaoPrintf;
        const tipoPtr = this.construtor.getPtrTy();
        const tipoRetorno = this.construtor.getInt32Ty();
        const tipoFuncao = llvm.FunctionType.get(tipoRetorno, [tipoPtr], true);
        this.funcaoPrintf = llvm.Function.Create(
            tipoFuncao,
            llvm.Function.LinkageTypes.ExternalLinkage,
            'printf',
            this.modulo
        );
        return this.funcaoPrintf;
    }

    /**
     * Compila um programa já resolvido pelas pré-passagens de `@designliquido/portugues-puro`
     * e retorna a representação textual em LLVM IR.
     * @param programa Programa resolvido contendo AST, tipos, globais, catálogo e externas.
     */
    compilar(programa: ProgramaResolvidoInterface): string {
        if (programa.erros.length > 0 && !this.ignorarErros) {
            throw new Error(`Erros encontrados antes da geração LLVM:\n${programa.erros.join('\n')}`);
        }

        this.slotsLocais.clear();
        this.runtime.inicializar();
        this.globais.emitirGlobais(programa.globais, programa.tipos);
        this.ffi.declararExternas(programa.externas);
        this.rotinas.declararTodas(
            programa.catalogoRotinas,
            programa.tipos,
            this.bibliotecaDinamica,
            this.alvo.nome.startsWith('windows')
        );

        const expressoes = new CompiladorExpressoesLlvm(
            this.construtor,
            this.globais,
            programa.tipos,
            (nome) => this.slotsLocais.get(nome),
            this.resolvedorTipos
        );

        for (const rotinaCompilada of this.rotinas.listar()) {
            this.compilarCorpoRotina(rotinaCompilada, expressoes);
        }

        if (this.bibliotecaDinamica) {
            return this.modulo.print();
        }

        this.slotsLocais.clear();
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

        let possuiInstrucoesNivelSuperior = false;
        for (const declaracao of programa.declaracoes) {
            if (declaracao instanceof DefinicaoRotina) continue;
            possuiInstrucoesNivelSuperior = true;
            this.compilarDeclaracao(declaracao, expressoes);
        }

        if (!possuiInstrucoesNivelSuperior) {
            for (const entrada of programa.catalogoRotinas.listarEntradas()) {
                const texto = entrada.assinaturas[0]?.texto.toLowerCase() ?? '';
                if (texto.includes('para que se execute') && entrada.assinaturas[0]?.parametros.length === 0) {
                    const rotinaExec = this.rotinas.obterPorId(entrada.rotinaId);
                    if (rotinaExec) {
                        this.construtor.CreateCall(rotinaExec.funcao, []);
                    }
                    break;
                }
            }
        }

        if (!this.construtor.GetInsertBlock().getTerminator()) {
            this.construtor.CreateRet(this.construtor.getInt32(0));
        }

        return this.modulo.print();
    }

    /**
     * Compila o corpo de uma `DefinicaoRotina` dentro da sua função LLVM.
     * @param rotinaCompilada Metadados e assinatura LLVM da rotina.
     * @param expressoes Compilador de expressões.
     */
    private compilarCorpoRotina(rotinaCompilada: RotinaCompiladaLlvm, expressoes: CompiladorExpressoesLlvm): void {
        this.slotsLocais.clear();
        const { definicao, funcao, tiposParametros } = rotinaCompilada;
        const blocoEntrada = llvm.BasicBlock.Create(this.contexto, 'entrada', funcao);
        this.construtor.SetInsertPoint(blocoEntrada);

        const parametros = definicao.cabecalhos[0]?.parametros ?? [];
        for (let i = 0; i < parametros.length; i++) {
            const arg = funcao.getArg(i);
            const nomeParam = parametros[i].nome.toLowerCase();
            this.slotsLocais.set(nomeParam, {
                ptr: arg,
                tipo: tiposParametros[i],
                nomeTipo: parametros[i].tipo.toLowerCase()
            });
        }

        for (const decl of definicao.corpo) {
            if (this.construtor.GetInsertBlock().getTerminator()) break;
            this.compilarDeclaracao(decl, expressoes, definicao);
        }

        if (!this.construtor.GetInsertBlock().getTerminator()) {
            if (definicao.tipoRotina === 'decisora') {
                this.construtor.CreateRet(this.construtor.getInt1(false));
            } else {
                this.construtor.CreateRetVoid();
            }
        }
    }

    /**
     * Isola um parâmetro por valor (`Isole`), alocando novo `alloca` e copiando o conteúdo.
     * @param nome Nome do parâmetro em minúsculas.
     */
    isolarParametro(nome: string): void {
        const atual = this.slotsLocais.get(nome);
        if (!atual) return;
        const valor = this.construtor.CreateLoad(atual.tipo, atual.ptr, `iso_val_${nome}`);
        const novoPtr = this.construtor.CreateAlloca(atual.tipo, null, `iso_${nome}`);
        this.construtor.CreateStore(valor, novoPtr);
        this.slotsLocais.set(nome, { ptr: novoPtr, tipo: atual.tipo });
    }

    /**
     * Despacha uma declaração da AST para geração de LLVM IR.
     * @param declaracao Declaração da AST.
     * @param expressoes Compilador de expressões associado.
     * @param rotinaAtual Rotina em compilação, se houver.
     */
    private compilarDeclaracao(
        declaracao: Declaracao,
        expressoes: CompiladorExpressoesLlvm,
        rotinaAtual?: DefinicaoRotina
    ): void {
        if (declaracao instanceof Escreva) {
            this.compilarEscreva(declaracao, expressoes);
            return;
        }

        if (declaracao instanceof Diga) {
            this.construtor.CreateRet(this.construtor.getInt1(declaracao.valor));
            return;
        }

        if (declaracao instanceof Retorne) {
            if (rotinaAtual?.tipoRotina === 'decisora') {
                this.construtor.CreateRet(this.construtor.getInt1(false));
            } else if (rotinaAtual) {
                this.construtor.CreateRetVoid();
            } else {
                this.construtor.CreateRet(this.construtor.getInt32(0));
            }
            return;
        }

        if (declaracao instanceof Chamada) {
            this.compilarChamada(declaracao, expressoes);
            return;
        }

        if (declaracao instanceof Se) {
            this.fluxo.compilarSe(
                declaracao,
                expressoes,
                (args) => this.prepararArgumentos(args, expressoes),
                (bloco) => {
                    for (const d of bloco) {
                        if (this.construtor.GetInsertBlock().getTerminator()) break;
                        this.compilarDeclaracao(d, expressoes, rotinaAtual);
                    }
                }
            );
            return;
        }

        if (declaracao instanceof Itere) {
            this.fluxo.compilarItere(declaracao);
            return;
        }

        if (declaracao instanceof Pare) {
            this.fluxo.compilarPare(declaracao);
            return;
        }

        if (declaracao instanceof Reitere) {
            this.fluxo.compilarReitere(declaracao);
            return;
        }

        if (declaracao instanceof Preserve) {
            if (declaracao.parametro instanceof ReferenciaContexto) {
                this.isolarParametro(declaracao.parametro.nome.toLowerCase());
            }
            return;
        }

        if (declaracao instanceof Permute) {
            const slotA = this.resolverSlotParaConstruto(declaracao.primeiro, expressoes);
            const slotB = this.resolverSlotParaConstruto(declaracao.segundo, expressoes);
            if (slotA && slotB) {
                const valA = this.construtor.CreateLoad(slotA.tipo, slotA.ptr, 'perm_a');
                const valB = this.construtor.CreateLoad(slotB.tipo, slotB.ptr, 'perm_b');
                this.construtor.CreateStore(valB, slotA.ptr);
                this.construtor.CreateStore(valA, slotB.ptr);
            }
            return;
        }

        if (this.listasTextos.tentarCompilar(declaracao, (c) => this.prepararArgumentos([c], expressoes)[0])) {
            return;
        }

        if (declaracao instanceof Processe) {
            this.ffi.compilarProcesse(declaracao, expressoes, (nomeDestino, valor) => {
                const gv = this.globais.obter(nomeDestino);
                if (gv) {
                    this.construtor.CreateStore(valor, gv);
                    return;
                }
                const slot = this.slotsLocais.get(nomeDestino);
                if (slot) {
                    this.construtor.CreateStore(valor, slot.ptr);
                }
            });
            return;
        }

        if (declaracao instanceof Atribua) {
            const valor = expressoes.emitir(declaracao.valor);
            if (declaracao.conceitoAlvo instanceof AcessoPossessivo) {
                const end = expressoes.resolverEnderecoPossessivo(declaracao.conceitoAlvo);
                if (end) {
                    this.construtor.CreateStore(valor, end.ptr);
                }
                return;
            }
            if (declaracao.conceitoAlvo instanceof ReferenciaContexto) {
                const nome = declaracao.conceitoAlvo.nome.toLowerCase();
                const gv = this.globais.obter(nome);
                if (gv) {
                    this.construtor.CreateStore(valor, gv);
                    return;
                }
                let slot = this.slotsLocais.get(nome);
                if (!slot) {
                    const ptr = this.construtor.CreateAlloca(valor.getType(), null, nome);
                    slot = { ptr, tipo: valor.getType(), nomeTipo: nome };
                    this.slotsLocais.set(nome, slot);
                }
                this.construtor.CreateStore(valor, slot.ptr);
            }
            return;
        }

        if (declaracao instanceof OperacaoAritmetica) {
            const destino = declaracao.alvo instanceof AcessoPossessivo
                ? (() => {
                    const end = expressoes.resolverEnderecoPossessivo(declaracao.alvo);
                    return end ? { ptr: end.ptr, tipo: end.tipoCampo } : undefined;
                })()
                : declaracao.alvo instanceof ReferenciaContexto
                    ? (this.slotsLocais.get(declaracao.alvo.nome.toLowerCase()) ?? (() => {
                        const gv = this.globais.obter(declaracao.alvo.nome.toLowerCase());
                        return gv ? { ptr: gv, tipo: gv.getValueType() } : undefined;
                    })())
                    : undefined;
            if (!destino) return;

            const atual = this.construtor.CreateLoad(destino.tipo, destino.ptr, 'cur_op');
            const operando = expressoes.emitir(declaracao.operando);
            let resultado: llvm.Value = atual;
            switch (declaracao.verbo) {
                case 'adicione': resultado = this.construtor.CreateAdd(atual, operando, 'add'); break;
                case 'subtraia': resultado = this.construtor.CreateSub(atual, operando, 'sub'); break;
                case 'multiplique': resultado = this.construtor.CreateMul(atual, operando, 'mul'); break;
                case 'divida': resultado = this.construtor.CreateSDiv(atual, operando, 'div'); break;
            }
            this.construtor.CreateStore(resultado, destino.ptr);
            return;
        }
    }

    /**
     * Emite chamada LLVM para `Chamada`, usando `chamadaCanonica` quando disponível.
     * @param declaracao Declaração `Chamada` da AST.
     * @param expressoes Compilador de expressões.
     */
    private compilarChamada(declaracao: Chamada, expressoes: CompiladorExpressoesLlvm): void {
        const alvo = declaracao.chamadaCanonica ?? (declaracao.candidatos[0] ? {
            rotinaId: declaracao.candidatos[0].cabecalho.rotina.id,
            cabecalho: declaracao.candidatos[0].cabecalho,
            argumentos: declaracao.candidatos[0].argumentos
        } : undefined);
        if (!alvo) return;

        const rotinaCompilada = this.rotinas.obterPorId(alvo.rotinaId);
        if (!rotinaCompilada) return;

        const argsLlvm = this.prepararArgumentos(alvo.argumentos, expressoes);
        this.construtor.CreateCall(rotinaCompilada.funcao, argsLlvm);
    }

    /**
     * Resolve o ponteiro e tipo de um `ReferenciaContexto` ou `AcessoPossessivo`.
     */
    private resolverSlotParaConstruto(
        construto: Construto,
        expressoes: CompiladorExpressoesLlvm
    ): SlotLocalLlvm | undefined {
        if (construto instanceof AcessoPossessivo) {
            const end = expressoes.resolverEnderecoPossessivo(construto);
            return end ? { ptr: end.ptr, tipo: end.tipoCampo, nomeTipo: end.nomeTipoCampo } : undefined;
        }
        if (construto instanceof ReferenciaContexto) {
            const nome = construto.nome.toLowerCase();
            const local = this.slotsLocais.get(nome);
            if (local) return local;
            const gvInfo = this.globais.obterComTipo(nome);
            if (gvInfo) return { ptr: gvInfo.gv, tipo: gvInfo.gv.getValueType(), nomeTipo: gvInfo.nomeTipo };
        }
        return undefined;
    }

    /**
     * Converte expressões de argumento em ponteiros (`ptr`) para passagem por referência.
     */
    private prepararArgumentos(argumentos: Construto[], expressoes: CompiladorExpressoesLlvm): llvm.Value[] {
        const argsLlvm: llvm.Value[] = [];
        for (const argExpr of argumentos) {
            if (argExpr instanceof ReferenciaContexto) {
                const nome = argExpr.nome.toLowerCase();
                const local = this.slotsLocais.get(nome);
                if (local) {
                    argsLlvm.push(local.ptr);
                    continue;
                }
                const gv = this.globais.obter(nome);
                if (gv) {
                    argsLlvm.push(gv);
                    continue;
                }
            }
            const val = expressoes.emitir(argExpr);
            const temp = this.construtor.CreateAlloca(val.getType(), null, 'arg_tmp');
            this.construtor.CreateStore(val, temp);
            argsLlvm.push(temp);
        }
        return argsLlvm;
    }

    /**
     * Emite chamada `printf` para declarações `Escreva`.
     * @param declaracao Declaração `Escreva` da AST.
     * @param expressoes Compilador de expressões.
     */
    private compilarEscreva(declaracao: Escreva, expressoes: CompiladorExpressoesLlvm): void {
        const printf = this.obterOuDeclararPrintf();
        for (const argumento of declaracao.argumentos) {
            const valor = expressoes.emitir(argumento);
            if (valor.getType() instanceof llvm.PointerType) {
                const formato = this.construtor.CreateGlobalStringPtr('%s\n', 'fmt_str');
                this.construtor.CreateCall(printf, [formato, valor]);
            } else {
                const formato = this.construtor.CreateGlobalStringPtr('%d\n', 'fmt_int');
                this.construtor.CreateCall(printf, [formato, valor]);
            }
        }
    }
}

export { ALVOS, AlvoCompilacao, alvoPadrao };
