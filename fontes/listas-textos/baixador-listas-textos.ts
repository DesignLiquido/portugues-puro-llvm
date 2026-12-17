import llvm from '@designliquido/llvm-bindings';
import { Construto } from '@designliquido/portugues-puro/construtos/construto';
import { AltereLetras } from '@designliquido/portugues-puro/declaracoes/altere-letras';
import { Apare } from '@designliquido/portugues-puro/declaracoes/apare';
import { Cite } from '@designliquido/portugues-puro/declaracoes/cite';
import { Converta } from '@designliquido/portugues-puro/declaracoes/converta';
import { Declaracao } from '@designliquido/portugues-puro/declaracoes/declaracao';
import { Decodifique } from '@designliquido/portugues-puro/declaracoes/decodifique';
import { Destrua } from '@designliquido/portugues-puro/declaracoes/destrua';
import { Encontre } from '@designliquido/portugues-puro/declaracoes/encontre';
import { Esvazie } from '@designliquido/portugues-puro/declaracoes/esvazie';
import { Limpe } from '@designliquido/portugues-puro/declaracoes/limpe';
import { Acrescente, Anteponha, Classifique, Crie, Insira, Obtenha, Remova, Subdivida } from '@designliquido/portugues-puro/declaracoes/listas';
import { RemovaAspas } from '@designliquido/portugues-puro/declaracoes/remova-aspas';
import { Substitua } from '@designliquido/portugues-puro/declaracoes/substitua';

/**
 * Baixa declarações de listas e textos/conversões para chamadas às funções
 * de runtime `pp_lista_*`, `pp_texto_*` e `pp_converter_valor`.
 */
export class BaixadorListasTextosLlvm {
    private modulo: llvm.Module;
    private construtor: llvm.IRBuilder;

    constructor(modulo: llvm.Module, construtor: llvm.IRBuilder) {
        this.modulo = modulo;
        this.construtor = construtor;
    }

    /**
     * Tenta baixar uma declaração de lista ou texto; retorna `true` se tratada.
     * @param declaracao Declaração da AST.
     * @param paraPonteiro Função auxiliar para obter o `ptr` de um construto/destino.
     */
    tentarCompilar(
        declaracao: Declaracao,
        paraPonteiro: (c: Construto) => llvm.Value
    ): boolean {
        if (declaracao instanceof Crie) {
            const fn = this.modulo.getFunction('pp_lista_criar');
            if (fn && declaracao.alvo) {
                const ptrLista = this.construtor.CreateCall(fn, [this.construtor.getInt32(0)], 'nova_lista');
                const destPtr = paraPonteiro(declaracao.alvo);
                this.construtor.CreateStore(ptrLista, destPtr);
            }
            return true;
        }

        if (declaracao instanceof Acrescente) {
            const fn = this.modulo.getFunction('pp_lista_acrescentar');
            if (fn) {
                this.construtor.CreateCall(fn, [paraPonteiro(declaracao.alvo), paraPonteiro(declaracao.valor)]);
            }
            return true;
        }

        if (declaracao instanceof Anteponha) {
            const fn = this.modulo.getFunction('pp_lista_anteponha');
            if (fn) {
                this.construtor.CreateCall(fn, [paraPonteiro(declaracao.alvo), paraPonteiro(declaracao.valor)]);
            }
            return true;
        }

        if (declaracao instanceof Insira) {
            const fn = this.modulo.getFunction('pp_lista_inserir');
            if (fn) {
                const ref = declaracao.referencia ? paraPonteiro(declaracao.referencia) : llvm.ConstantPointerNull.get(this.construtor.getPtrTy());
                this.construtor.CreateCall(fn, [paraPonteiro(declaracao.alvo), paraPonteiro(declaracao.valor), ref]);
            }
            return true;
        }

        if (declaracao instanceof Obtenha) {
            const fn = this.modulo.getFunction('pp_lista_obter');
            if (fn) {
                const res = this.construtor.CreateCall(fn, [paraPonteiro(declaracao.origem), this.construtor.getInt32(0)], 'item_obtido');
                this.construtor.CreateStore(res, paraPonteiro(declaracao.alvo));
            }
            return true;
        }

        if (declaracao instanceof Remova) {
            const fn = this.modulo.getFunction('pp_lista_remover');
            if (fn) {
                this.construtor.CreateCall(fn, [paraPonteiro(declaracao.lista), paraPonteiro(declaracao.item)]);
            }
            return true;
        }

        if (declaracao instanceof Subdivida) {
            const fn = this.modulo.getFunction('pp_lista_subdivida');
            if (fn) {
                const nullPtr = llvm.ConstantPointerNull.get(this.construtor.getPtrTy());
                const p1 = declaracao.alvos[0] ? paraPonteiro(declaracao.alvos[0]) : nullPtr;
                const p2 = declaracao.alvos[1] ? paraPonteiro(declaracao.alvos[1]) : nullPtr;
                this.construtor.CreateCall(fn, [paraPonteiro(declaracao.origem), p1, p2]);
            }
            return true;
        }

        if (declaracao instanceof Classifique) {
            const fn = this.modulo.getFunction('pp_lista_classificar');
            if (fn) {
                this.construtor.CreateCall(fn, [paraPonteiro(declaracao.lista)]);
            }
            return true;
        }

        if (declaracao instanceof Limpe) {
            const fn = this.modulo.getFunction('pp_lista_limpar');
            if (fn) {
                this.construtor.CreateCall(fn, [paraPonteiro(declaracao.alvo)]);
            }
            return true;
        }

        if (declaracao instanceof Esvazie) {
            const fn = this.modulo.getFunction('pp_lista_esvaziar');
            if (fn) {
                this.construtor.CreateCall(fn, [paraPonteiro(declaracao.alvo)]);
            }
            return true;
        }

        if (declaracao instanceof Destrua) {
            const fn = this.modulo.getFunction('pp_lista_destruir');
            if (fn) {
                this.construtor.CreateCall(fn, [paraPonteiro(declaracao.alvo)]);
            }
            return true;
        }

        if (declaracao instanceof AltereLetras) {
            const fn = this.modulo.getFunction('pp_texto_alterar_letras');
            if (fn) {
                this.construtor.CreateCall(fn, [paraPonteiro(declaracao.alvo), this.construtor.getInt32(0)]);
            }
            return true;
        }

        if (declaracao instanceof Apare) {
            const fn = this.modulo.getFunction('pp_texto_aparar');
            if (fn) {
                this.construtor.CreateCall(fn, [paraPonteiro(declaracao.alvo)]);
            }
            return true;
        }

        if (declaracao instanceof Substitua) {
            const fn = this.modulo.getFunction('pp_texto_substituir');
            if (fn) {
                this.construtor.CreateCall(fn, [
                    paraPonteiro(declaracao.texto),
                    paraPonteiro(declaracao.trecho),
                    paraPonteiro(declaracao.novo)
                ]);
            }
            return true;
        }

        if (declaracao instanceof Encontre) {
            const fn = this.modulo.getFunction('pp_texto_encontrar');
            if (fn) {
                this.construtor.CreateCall(fn, [paraPonteiro(declaracao.alvo), paraPonteiro(declaracao.trecho)], 'pos_encontrada');
            }
            return true;
        }

        if (declaracao instanceof RemovaAspas) {
            const fn = this.modulo.getFunction('pp_texto_remover_aspas');
            if (fn) {
                this.construtor.CreateCall(fn, [paraPonteiro(declaracao.alvo)]);
            }
            return true;
        }

        if (declaracao instanceof Cite) {
            const fn = this.modulo.getFunction('pp_texto_citar');
            if (fn) {
                this.construtor.CreateCall(fn, [paraPonteiro(declaracao.alvo)]);
            }
            return true;
        }

        if (declaracao instanceof Decodifique) {
            const fn = this.modulo.getFunction('pp_texto_decodificar');
            if (fn) {
                const codigoPtr = this.construtor.CreateGlobalStringPtr(declaracao.codigo, 'x86_hex');
                this.construtor.CreateCall(fn, [codigoPtr]);
            }
            return true;
        }

        if (declaracao instanceof Converta) {
            const fn = this.modulo.getFunction('pp_converter_valor');
            if (fn) {
                this.construtor.CreateCall(fn, [paraPonteiro(declaracao.origem), paraPonteiro(declaracao.alvo)]);
            }
            return true;
        }

        return false;
    }
}
