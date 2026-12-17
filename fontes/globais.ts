import llvm from '@designliquido/llvm-bindings';
import { InformacaoTipoInterface } from '@designliquido/portugues-puro/interfaces/informacao-tipo-interface';
import { VariavelGlobalResolvidaInterface } from '@designliquido/portugues-puro/interfaces/variavel-global-resolvida-interface';
import { ResolvedorTiposLlvm } from './resolucao-tipos';

export interface GlobalLlvmInfo {
    gv: llvm.GlobalVariable;
    nomeTipo: string;
}

/**
 * Emite e indexa variáveis globais LLVM a partir de `VariavelGlobalResolvidaInterface`.
 */
export class GerenciadorGlobaisLlvm {
    private modulo: llvm.Module;
    private construtor: llvm.IRBuilder;
    private resolvedorTipos: ResolvedorTiposLlvm;
    private globaisPorNome: Map<string, GlobalLlvmInfo> = new Map();

    constructor(modulo: llvm.Module, construtor: llvm.IRBuilder, resolvedorTipos: ResolvedorTiposLlvm) {
        this.modulo = modulo;
        this.construtor = construtor;
        this.resolvedorTipos = resolvedorTipos;
    }

    /**
     * Emite todas as variáveis globais resolvidas no módulo LLVM.
     * @param globais Mapa de variáveis globais resolvidas na pré-passagem.
     * @param tipos Mapa de tipos resolvidos do programa.
     */
    emitirGlobais(
        globais: Map<string, VariavelGlobalResolvidaInterface>,
        tipos: Map<string, InformacaoTipoInterface>
    ): void {
        for (const globalInfo of globais.values()) {
            const tipoLlvm = this.resolvedorTipos.mapearTipo(globalInfo.tipo, tipos);
            const nomeSimbolo = `global_${globalInfo.nomeCompleto.replace(/[^a-zA-Z0-9_]/g, '_')}`;

            let inicializador: llvm.Constant;
            if (tipoLlvm.isIntegerTy(1)) {
                inicializador = this.construtor.getInt1(Boolean(globalInfo.valorInicial));
            } else if (tipoLlvm.isIntegerTy(8)) {
                const v = typeof globalInfo.valorInicial === 'number' ? Math.trunc(globalInfo.valorInicial) : 0;
                inicializador = this.construtor.getInt8(v);
            } else if (tipoLlvm.isIntegerTy(32)) {
                const v = typeof globalInfo.valorInicial === 'number' ? Math.trunc(globalInfo.valorInicial) : 0;
                inicializador = this.construtor.getInt32(v);
            } else {
                inicializador = llvm.Constant.getNullValue(tipoLlvm);
            }

            const gv = new llvm.GlobalVariable(
                this.modulo,
                tipoLlvm,
                false,
                llvm.GlobalValue.LinkageTypes.InternalLinkage,
                inicializador,
                nomeSimbolo
            );

            const infoGlobal: GlobalLlvmInfo = { gv, nomeTipo: globalInfo.tipo.nome.toLowerCase() };
            this.globaisPorNome.set(globalInfo.nomeCompleto.toLowerCase(), infoGlobal);
            if (!this.globaisPorNome.has(globalInfo.nomeResumido.toLowerCase())) {
                this.globaisPorNome.set(globalInfo.nomeResumido.toLowerCase(), infoGlobal);
            }
        }
    }

    /**
     * Busca uma variável global LLVM pelo nome completo ou resumido.
     * @param nome Nome da variável.
     */
    obter(nome: string): llvm.GlobalVariable | undefined {
        return this.globaisPorNome.get(nome.toLowerCase())?.gv;
    }

    /**
     * Busca uma variável global LLVM e seu nome de tipo resolvido.
     * @param nome Nome da variável.
     */
    obterComTipo(nome: string): GlobalLlvmInfo | undefined {
        return this.globaisPorNome.get(nome.toLowerCase());
    }
}
