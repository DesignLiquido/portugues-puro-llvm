import llvm from '@designliquido/llvm-bindings';

/**
 * Define os tipos estruturais nativos para listas duplamente encadeadas
 * e declara as funções de suporte em tempo de execução para listas e textos.
 */
export class RuntimeListasTextosLlvm {
    private contexto: llvm.LLVMContext;
    private modulo: llvm.Module;
    private construtor: llvm.IRBuilder;
    private tipoLista?: llvm.StructType;
    private tipoNoLista?: llvm.StructType;

    constructor(contexto: llvm.LLVMContext, modulo: llvm.Module, construtor: llvm.IRBuilder) {
        this.contexto = contexto;
        this.modulo = modulo;
        this.construtor = construtor;
    }

    /**
     * Inicializa os tipos e protótipos de runtime de listas/textos no módulo LLVM.
     */
    inicializar(): void {
        const ptr = this.construtor.getPtrTy();
        const i32 = this.construtor.getInt32Ty();
        const voidTy = this.construtor.getVoidTy();

        if (!this.tipoNoLista) {
            this.tipoNoLista = llvm.StructType.create(this.contexto, [ptr, ptr, ptr], 'pp_no_lista');
        }
        if (!this.tipoLista) {
            this.tipoLista = llvm.StructType.create(this.contexto, [ptr, ptr, i32], 'pp_lista');
        }

        const funcoes: Array<[string, llvm.Type, llvm.Type[]]> = [
            ['pp_lista_criar', ptr, [i32]],
            ['pp_lista_acrescentar', voidTy, [ptr, ptr]],
            ['pp_lista_anteponha', voidTy, [ptr, ptr]],
            ['pp_lista_inserir', voidTy, [ptr, ptr, ptr]],
            ['pp_lista_obter', ptr, [ptr, i32]],
            ['pp_lista_remover', voidTy, [ptr, ptr]],
            ['pp_lista_subdivida', voidTy, [ptr, ptr, ptr]],
            ['pp_lista_classificar', voidTy, [ptr]],
            ['pp_lista_limpar', voidTy, [ptr]],
            ['pp_lista_esvaziar', voidTy, [ptr]],
            ['pp_lista_destruir', voidTy, [ptr]],
            ['pp_texto_juntar', ptr, [ptr, ptr]],
            ['pp_texto_alterar_letras', voidTy, [ptr, i32]],
            ['pp_texto_aparar', voidTy, [ptr]],
            ['pp_texto_substituir', voidTy, [ptr, ptr, ptr]],
            ['pp_texto_encontrar', i32, [ptr, ptr]],
            ['pp_texto_remover_aspas', voidTy, [ptr]],
            ['pp_texto_citar', voidTy, [ptr]],
            ['pp_texto_decodificar', voidTy, [ptr]],
            ['pp_converter_valor', voidTy, [ptr, ptr]]
        ];

        for (const [nome, ret, params] of funcoes) {
            if (!this.modulo.getFunction(nome)) {
                const fnTy = llvm.FunctionType.get(ret, params, false);
                llvm.Function.Create(fnTy, llvm.Function.LinkageTypes.ExternalLinkage, nome, this.modulo);
            }
        }
    }

    /**
     * Retorna o tipo estrutural LLVM da lista duplamente encadeada.
     */
    obterTipoLista(): llvm.StructType | undefined {
        return this.tipoLista;
    }
}
