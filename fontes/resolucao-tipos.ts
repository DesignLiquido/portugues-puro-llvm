import llvm from '@designliquido/llvm-bindings';
import { InformacaoTipoInterface } from '@designliquido/portugues-puro/interfaces/informacao-tipo-interface';

/**
 * Converte `InformacaoTipoInterface` (do núcleo `@designliquido/portugues-puro`)
 * para tipos LLVM (`llvm.Type`), mantendo cache de structs nomeadas.
 */
export class ResolvedorTiposLlvm {
    private contexto: llvm.LLVMContext;
    private construtor: llvm.IRBuilder;
    private structsCache: Map<string, llvm.StructType> = new Map();
    private tipoFracao?: llvm.StructType;

    constructor(contexto: llvm.LLVMContext, construtor: llvm.IRBuilder) {
        this.contexto = contexto;
        this.construtor = construtor;
    }

    /**
     * Retorna o tipo LLVM para `fração` (`{ i32, i32 }`).
     */
    obterTipoFracao(): llvm.StructType {
        if (!this.tipoFracao) {
            const i32 = this.construtor.getInt32Ty();
            this.tipoFracao = llvm.StructType.create(this.contexto, [i32, i32], 'fracao');
        }
        return this.tipoFracao;
    }

    /**
     * Converte um tipo resolvido para o `llvm.Type` correspondente.
     * @param info Informações do tipo resolvido.
     * @param tabelaTipos Mapa completo de tipos do programa.
     */
    mapearTipo(info: InformacaoTipoInterface | undefined, tabelaTipos: Map<string, InformacaoTipoInterface>): llvm.Type {
        if (!info) return this.construtor.getInt32Ty();
        if (info.apontaPara) return this.construtor.getPtrTy();

        const nome = info.nome.toLowerCase();
        if (nome === 'byte' || nome === 'caractere') return this.construtor.getInt8Ty();
        if (nome === 'bandeira') return this.construtor.getInt1Ty();
        if (nome === 'fração') return this.obterTipoFracao();
        if (nome === 'string' || nome === 'texto' || nome === 'ponteiro' || nome === 'lista') {
            return this.construtor.getPtrTy();
        }

        if (info.campos && info.campos.length > 0) {
            const existente = this.structsCache.get(nome);
            if (existente) return existente;

            const tipoStruct = llvm.StructType.create(this.contexto, `struct.${nome.replace(/\s+/g, '_')}`);
            this.structsCache.set(nome, tipoStruct);

            const camposLlvm: llvm.Type[] = [];
            for (const campo of info.campos) {
                if (campo.sob) continue;
                if (campo.referencia) {
                    camposLlvm.push(this.construtor.getPtrTy());
                    continue;
                }
                const nomeTipoCampo = (campo.tipo ?? campo.nome.split(/\s+/)[0] ?? 'número').toLowerCase();
                camposLlvm.push(this.mapearTipo(tabelaTipos.get(nomeTipoCampo), tabelaTipos));
            }
            tipoStruct.setBody(camposLlvm);
            return tipoStruct;
        }

        if (info.tipoBase) {
            const base = tabelaTipos.get(info.tipoBase.toLowerCase());
            if (base) return this.mapearTipo(base, tabelaTipos);
        }

        return this.construtor.getInt32Ty();
    }

    /**
     * Resolve o índice físico de um campo em uma estrutura (suportando campos sobrepostos `sob`).
     * @param info Informações da estrutura.
     * @param nomeCampo Nome do campo acessado.
     * @param tabelaTipos Mapa de tipos resolvidos.
     */
    obterIndiceETipoCampo(
        info: InformacaoTipoInterface,
        nomeCampo: string,
        tabelaTipos: Map<string, InformacaoTipoInterface>
    ): { indice: number; tipo: llvm.Type } | undefined {
        if (!info.campos) return undefined;
        const alvo = nomeCampo.toLowerCase();

        let nomeResolvido = alvo;
        const campoSob = info.campos.find(c => c.nome.toLowerCase() === alvo && c.sob);
        if (campoSob?.sob) {
            nomeResolvido = campoSob.sob.toLowerCase();
        }

        let indiceFisico = 0;
        for (const campo of info.campos) {
            if (campo.sob) continue;
            if (campo.nome.toLowerCase() === nomeResolvido) {
                const tipoCampoNome = (campo.tipo ?? campo.nome.split(/\s+/)[0] ?? 'número').toLowerCase();
                const tipoLlvm = campo.referencia
                    ? this.construtor.getPtrTy()
                    : this.mapearTipo(tabelaTipos.get(tipoCampoNome), tabelaTipos);
                return { indice: indiceFisico, tipo: tipoLlvm };
            }
            indiceFisico++;
        }
        return undefined;
    }
}
