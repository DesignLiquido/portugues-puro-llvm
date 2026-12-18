/**
 * Alvos de compilação suportados pelo compilador LLVM de Português Puro.
 */
export interface AlvoCompilacao {
    nome: string;
    triple: string;
    extensaoExecutavel: string;
    extensaoBiblioteca: string;
}

export const ALVOS: Record<string, AlvoCompilacao> = {
    'windows-x64': {
        nome: 'windows-x64',
        triple: 'x86_64-pc-windows-msvc',
        extensaoExecutavel: '.exe',
        extensaoBiblioteca: '.dll'
    },
    'linux-x64': {
        nome: 'linux-x64',
        triple: 'x86_64-pc-linux-gnu',
        extensaoExecutavel: '',
        extensaoBiblioteca: '.so'
    },
    'macos-arm64': {
        nome: 'macos-arm64',
        triple: 'arm64-apple-macosx14.0.0',
        extensaoExecutavel: '',
        extensaoBiblioteca: '.dylib'
    },
    'wasm32-wasi': {
        nome: 'wasm32-wasi',
        triple: 'wasm32-unknown-wasi',
        extensaoExecutavel: '.wasm',
        extensaoBiblioteca: '.wasm'
    },
    'wasm32-freestanding': {
        nome: 'wasm32-freestanding',
        triple: 'wasm32-unknown-unknown',
        extensaoExecutavel: '.wasm',
        extensaoBiblioteca: '.wasm'
    }
};

/**
 * Seleciona o alvo padrão correspondente ao sistema operacional hospedeiro.
 */
export function alvoPadrao(): AlvoCompilacao {
    if (process.platform === 'win32') return ALVOS['windows-x64'];
    if (process.platform === 'darwin') return ALVOS['macos-arm64'];
    return ALVOS['linux-x64'];
}
