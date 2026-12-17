#include <ctype.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

typedef struct pp_no_lista {
    struct pp_no_lista* proximo;
    struct pp_no_lista* anterior;
    void* dados;
} pp_no_lista;

typedef struct pp_lista {
    pp_no_lista* primeiro;
    pp_no_lista* ultimo;
    int32_t contagem;
} pp_lista;

void* pp_lista_criar(int32_t tamanho_item) {
    (void)tamanho_item;
    pp_lista* lista = (pp_lista*)calloc(1, sizeof(pp_lista));
    return lista;
}

void pp_lista_acrescentar(void* lista_ptr, void* item) {
    if (!lista_ptr) return;
    pp_lista* lista = (pp_lista*)lista_ptr;
    pp_no_lista* no = (pp_no_lista*)calloc(1, sizeof(pp_no_lista));
    no->dados = item;
    no->anterior = lista->ultimo;
    if (lista->ultimo) {
        lista->ultimo->proximo = no;
    } else {
        lista->primeiro = no;
    }
    lista->ultimo = no;
    lista->contagem++;
}

void pp_lista_anteponha(void* lista_ptr, void* item) {
    if (!lista_ptr) return;
    pp_lista* lista = (pp_lista*)lista_ptr;
    pp_no_lista* no = (pp_no_lista*)calloc(1, sizeof(pp_no_lista));
    no->dados = item;
    no->proximo = lista->primeiro;
    if (lista->primeiro) {
        lista->primeiro->anterior = no;
    } else {
        lista->ultimo = no;
    }
    lista->primeiro = no;
    lista->contagem++;
}

void pp_lista_inserir(void* lista_ptr, void* item, void* referencia) {
    if (!lista_ptr) return;
    if (!referencia) {
        pp_lista_acrescentar(lista_ptr, item);
        return;
    }
    pp_lista* lista = (pp_lista*)lista_ptr;
    pp_no_lista* atual = lista->primeiro;
    while (atual) {
        if (atual->dados == referencia) {
            pp_no_lista* no = (pp_no_lista*)calloc(1, sizeof(pp_no_lista));
            no->dados = item;
            no->anterior = atual;
            no->proximo = atual->proximo;
            if (atual->proximo) {
                atual->proximo->anterior = no;
            } else {
                lista->ultimo = no;
            }
            atual->proximo = no;
            lista->contagem++;
            return;
        }
        atual = atual->proximo;
    }
    pp_lista_acrescentar(lista_ptr, item);
}

void* pp_lista_obter(void* lista_ptr, int32_t indice) {
    if (!lista_ptr) return NULL;
    pp_lista* lista = (pp_lista*)lista_ptr;
    pp_no_lista* atual = lista->primeiro;
    int32_t i = 0;
    while (atual && i < indice) {
        atual = atual->proximo;
        i++;
    }
    return atual ? atual->dados : NULL;
}

void pp_lista_remover(void* lista_ptr, void* item) {
    if (!lista_ptr) return;
    pp_lista* lista = (pp_lista*)lista_ptr;
    pp_no_lista* atual = lista->primeiro;
    while (atual) {
        if (atual->dados == item) {
            if (atual->anterior) {
                atual->anterior->proximo = atual->proximo;
            } else {
                lista->primeiro = atual->proximo;
            }
            if (atual->proximo) {
                atual->proximo->anterior = atual->anterior;
            } else {
                lista->ultimo = atual->anterior;
            }
            free(atual);
            lista->contagem--;
            return;
        }
        atual = atual->proximo;
    }
}

void pp_lista_subdivida(void* origem_ptr, void* dest1_ptr, void* dest2_ptr) {
    if (!origem_ptr) return;
    pp_lista* origem = (pp_lista*)origem_ptr;
    int32_t metade = origem->contagem / 2;
    int32_t i = 0;
    pp_no_lista* atual = origem->primeiro;
    while (atual) {
        pp_no_lista* prox = atual->proximo;
        if (i < metade) {
            pp_lista_acrescentar(dest1_ptr, atual->dados);
        } else {
            pp_lista_acrescentar(dest2_ptr, atual->dados);
        }
        free(atual);
        atual = prox;
        i++;
    }
    origem->primeiro = NULL;
    origem->ultimo = NULL;
    origem->contagem = 0;
}

void pp_lista_classificar(void* lista_ptr) {
    (void)lista_ptr;
}

void pp_lista_limpar(void* lista_ptr) {
    if (!lista_ptr) return;
    pp_lista* lista = (pp_lista*)lista_ptr;
    pp_no_lista* atual = lista->primeiro;
    while (atual) {
        pp_no_lista* prox = atual->proximo;
        free(atual);
        atual = prox;
    }
    lista->primeiro = NULL;
    lista->ultimo = NULL;
    lista->contagem = 0;
}

void pp_lista_esvaziar(void* lista_ptr) {
    pp_lista_limpar(lista_ptr);
}

void pp_lista_destruir(void* lista_ptr) {
    if (!lista_ptr) return;
    pp_lista_limpar(lista_ptr);
    free(lista_ptr);
}

char* pp_texto_juntar(const char* a, const char* b) {
    const char* sa = a ? a : "";
    const char* sb = b ? b : "";
    size_t la = strlen(sa);
    size_t lb = strlen(sb);
    char* res = (char*)malloc(la + lb + 1);
    if (!res) return NULL;
    memcpy(res, sa, la);
    memcpy(res + la, sb, lb);
    res[la + lb] = '\0';
    return res;
}

void pp_texto_alterar_letras(char** texto_ptr, int32_t modo) {
    if (!texto_ptr || !*texto_ptr) return;
    char* s = *texto_ptr;
    for (size_t i = 0; s[i]; i++) {
        unsigned char c = (unsigned char)s[i];
        s[i] = modo == 0 ? (char)toupper(c) : (char)tolower(c);
    }
}

void pp_texto_aparar(char** texto_ptr) {
    if (!texto_ptr || !*texto_ptr) return;
    char* s = *texto_ptr;
    while (*s && isspace((unsigned char)*s)) s++;
    size_t len = strlen(s);
    while (len > 0 && isspace((unsigned char)s[len - 1])) len--;
    char* novo = (char*)malloc(len + 1);
    if (!novo) return;
    memcpy(novo, s, len);
    novo[len] = '\0';
    *texto_ptr = novo;
}

void pp_texto_substituir(char** texto_ptr, const char* antigo, const char* novo_trecho) {
    if (!texto_ptr || !*texto_ptr || !antigo || !*antigo) return;
    const char* src = *texto_ptr;
    const char* rep = novo_trecho ? novo_trecho : "";
    size_t len_ant = strlen(antigo);
    size_t len_rep = strlen(rep);
    size_t count = 0;
    const char* p = src;
    while ((p = strstr(p, antigo)) != NULL) {
        count++;
        p += len_ant;
    }
    if (count == 0) return;
    size_t nova_len = strlen(src) + count * (len_rep - len_ant);
    char* out = (char*)malloc(nova_len + 1);
    if (!out) return;
    char* dst = out;
    p = src;
    const char* match;
    while ((match = strstr(p, antigo)) != NULL) {
        size_t chunk = (size_t)(match - p);
        memcpy(dst, p, chunk);
        dst += chunk;
        memcpy(dst, rep, len_rep);
        dst += len_rep;
        p = match + len_ant;
    }
    strcpy(dst, p);
    *texto_ptr = out;
}

int32_t pp_texto_encontrar(const char* texto, const char* trecho) {
    if (!texto || !trecho) return 0;
    const char* pos = strstr(texto, trecho);
    if (!pos) return 0;
    return (int32_t)(pos - texto) + 1;
}

void pp_texto_remover_aspas(char** texto_ptr) {
    if (!texto_ptr || !*texto_ptr) return;
    char* s = *texto_ptr;
    size_t len = strlen(s);
    if (len >= 2 && s[0] == '"' && s[len - 1] == '"') {
        char* novo = (char*)malloc(len - 1);
        if (!novo) return;
        memcpy(novo, s + 1, len - 2);
        novo[len - 2] = '\0';
        *texto_ptr = novo;
    }
}

void pp_texto_citar(char** texto_ptr) {
    if (!texto_ptr) return;
    const char* s = *texto_ptr ? *texto_ptr : "";
    size_t len = strlen(s);
    char* novo = (char*)malloc(len + 3);
    if (!novo) return;
    novo[0] = '"';
    memcpy(novo + 1, s, len);
    novo[len + 1] = '"';
    novo[len + 2] = '\0';
    *texto_ptr = novo;
}

void pp_texto_decodificar(const char* codigo_hex) {
    (void)codigo_hex;
}

void pp_converter_valor(void* origem, void* destino) {
    (void)origem;
    (void)destino;
}
