# @designliquido/portugues-puro-llvm

Compilador LLVM para a linguagem **Português Puro**, utilizando [`@designliquido/portugues-puro`](https://github.com/DesignLiquido/portugues-puro) como núcleo de análise léxica, sintática e semântica, e [`@designliquido/llvm-bindings`](https://github.com/DesignLiquido/llvm-bindings) para geração de LLVM IR.

## Scripts

```bash
yarn empacotar
yarn testes-unitarios
yarn executar <arquivo.pop>
```

## Compilação de Executáveis

```bash
# Windows (padrão no Windows)
yarn executar meu_programa.pop -o meu_programa.exe

# Linux x64 (nativo no Linux ou via WSL clang no Windows)
yarn executar meu_programa.pop -a linux-x64 -o meu_programa
```

## Compilação como Biblioteca Dinâmica (ABI C: `.dll` / `.so` / `.dylib`)

Use `-b` ou `--biblioteca` para omitir `@main()` e exportar todas as rotinas do arquivo com `ExternalLinkage`:

```bash
# Windows (.dll + .lib + .exp)
yarn executar biblioteca.pop -b -o biblioteca.dll

# Linux (.so)
yarn executar biblioteca.pop -b -a linux-x64 -o libbiblioteca.so
```

### Convenção de Nomes e ABI C
- **Nomes de símbolos:** o prefixo (`Rotina para que se `, `Função para que se determine se `) e a pontuação final são removidos, acentos são normalizados e espaços viram `_`. Por exemplo:
  - `Rotina para que se duplique um número:` → `duplique_um_numero`
- **Parâmetros e retorno:** parâmetros são passados por ponteiro (`ptr` em LLVM IR, equivalente a `int32_t*` em C), preservando a semântica de referência da linguagem. Rotinas comuns retornam `void` e rotinas decisoras (`para que se determine se ...`) retornam `i1` (`bool`).

Exemplo de uso em C:

```c
#include <stdint.h>

extern void duplique_um_numero(int32_t* numero);

int main(void) {
    int32_t x = 21;
    duplique_um_numero(&x); // x passa a valer 42
    return 0;
}
```
