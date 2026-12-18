import { spawnSync } from 'child_process';
import { EntradaExternaInterface } from '@designliquido/portugues-puro/interfaces/entrada-externa-interface';
import { AlvoCompilacao, alvoPadrao, ALVOS } from './alvos';

export interface CadeiaFerramentas {
    alvo: AlvoCompilacao;
    cruzada: boolean;
    compiladorC: string[];
    ehZig: boolean;
    usarWsl?: boolean;
    sysroot?: string;
}

export interface OpcoesCadeiaFerramentas {
    alvo?: string;
    compiladorC?: string;
    sysroot?: string;
    existeNoPath?: (programa: string) => boolean;
}

/**
 * Verifica se um executável está disponível no PATH do sistema.
 * @param programa Nome do binário (ex.: `clang`, `zig`).
 */
export function programaDisponivel(programa: string): boolean {
    const argumento = programa === 'zig' ? 'version' : '--version';
    const resultado = spawnSync(programa, [argumento], { stdio: 'ignore', shell: false });
    return !resultado.error && resultado.status === 0;
}

/**
 * Converte um caminho do Windows (`D:\pasta\arquivo`) para o caminho equivalente no WSL (`/mnt/d/pasta/arquivo`).
 * @param caminhoWindows Caminho absoluto no Windows.
 */
export function caminhoParaWsl(caminhoWindows: string): string {
    const normalizado = caminhoWindows.replace(/\\/g, '/');
    const match = /^([A-Za-z]):\/(.*)$/.exec(normalizado);
    if (!match) return normalizado;
    return `/mnt/${match[1].toLowerCase()}/${match[2]}`;
}

/**
 * Resolve o alvo e o compilador C (`clang`, `zig cc` ou `wsl clang`) para geração de executáveis.
 * @param opcoes Opções de alvo e compilador.
 */
export function resolverCadeiaFerramentas(opcoes: OpcoesCadeiaFerramentas = {}): CadeiaFerramentas {
    const existeNoPath = opcoes.existeNoPath ?? programaDisponivel;
    const nativo = alvoPadrao();
    const alvoPedido = opcoes.alvo ? (ALVOS[opcoes.alvo] ?? nativo) : nativo;
    const cruzada = alvoPedido.nome !== nativo.nome;

    let compiladorC: string[];
    let usarWsl = false;
    if (opcoes.compiladorC && opcoes.compiladorC.trim()) {
        compiladorC = opcoes.compiladorC.trim().split(/\s+/);
    } else if (cruzada && existeNoPath('zig')) {
        compiladorC = ['zig', 'cc'];
    } else if (cruzada && process.platform === 'win32' && alvoPedido.nome === 'linux-x64' && existeNoPath('wsl')) {
        compiladorC = ['wsl', 'clang'];
        usarWsl = true;
    } else {
        compiladorC = ['clang'];
    }

    const ehZig = compiladorC[0].replace(/\.exe$/i, '').endsWith('zig');
    return {
        alvo: alvoPedido,
        cruzada,
        compiladorC,
        ehZig,
        usarWsl,
        sysroot: opcoes.sysroot || undefined
    };
}

/**
 * Converte a lista de DLLs externas referenciadas pelo programa em flags `-l<lib>` para o ligador
 * quando o alvo é Windows.
 * @param externas Lista de entradas externas coletadas pela pré-passagem.
 * @param alvo Alvo de compilação (padrão: alvo da máquina atual).
 */
export function flagsLigacaoDlls(externas: EntradaExternaInterface[], alvo: AlvoCompilacao = alvoPadrao()): string[] {
    if (!alvo.nome.startsWith('windows')) {
        return [];
    }
    const libs = new Set<string>();
    for (const ext of externas) {
        const base = ext.biblioteca.toLowerCase().replace(/\.dll$/i, '').trim();
        if (base) libs.add(`-l${base}`);
    }
    return Array.from(libs).sort();
}

/**
 * Monta o comando para compilar um arquivo `.ll` (e arquivos auxiliares/bibliotecas) em executável
 * ou biblioteca dinâmica (`.dll` / `.so` / `.dylib`).
 * @param cadeia Configuração da cadeia de ferramentas.
 * @param arquivoIr Caminho do arquivo `.ll`.
 * @param arquivoSaida Caminho do binário de saída.
 * @param extras Arquivos C/objeto adicionais e flags `-l...`.
 * @param bibliotecaDinamica Quando `true`, gera biblioteca compartilhada (`-shared` e `-fPIC` em POSIX).
 */
export function comandoCompilarExecutavel(
    cadeia: CadeiaFerramentas,
    arquivoIr: string,
    arquivoSaida: string,
    extras: string[] = [],
    bibliotecaDinamica = false
): [string, string[]] {
    const [programa, ...prefixo] = cadeia.compiladorC;
    const args: string[] = [...prefixo];
    const flagsShared = bibliotecaDinamica
        ? (cadeia.alvo.nome.startsWith('windows') ? ['-shared'] : ['-shared', '-fPIC'])
        : [];
    if (cadeia.usarWsl) {
        const extrasWsl = extras.map(item => (item.startsWith('-') ? item : caminhoParaWsl(item)));
        args.push(...flagsShared, caminhoParaWsl(arquivoIr), ...extrasWsl, '-o', caminhoParaWsl(arquivoSaida));
        return [programa, args];
    }
    if (cadeia.cruzada && !cadeia.ehZig) {
        args.push(`--target=${cadeia.alvo.triple}`);
        if (cadeia.sysroot) args.push(`--sysroot=${cadeia.sysroot}`);
    }
    args.push(...flagsShared, arquivoIr, ...extras, '-o', arquivoSaida);
    return [programa, args];
}
