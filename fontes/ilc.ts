#!/usr/bin/env node
import { execFileSync } from 'child_process';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { Command } from 'commander';
import { GeradorLst } from '@designliquido/portugues-puro/resolvedor/gerador-lst';
import { PipelineResolucao } from '@designliquido/portugues-puro/resolvedor/pipeline-resolucao';
import { ALVOS, alvoPadrao } from './alvos';
import { comandoCompilarExecutavel, flagsLigacaoDlls, resolverCadeiaFerramentas } from './cadeia-ferramentas';
import { CompiladorLLVM } from './compilador-llvm';
import { nomeSimboloExportado } from './rotinas/gerenciador-rotinas';

function lerArquivoPop(caminho: string): string[] {
    const buf = fs.readFileSync(caminho);
    let texto = buf.toString('utf8');
    if (texto.includes('\uFFFD')) {
        texto = new TextDecoder('windows-1252').decode(buf);
    }
    return texto.split(/\r?\n/);
}

function carregarLinhasEntrada(entrada: string): string[] {
    const stat = fs.statSync(entrada);
    if (!stat.isDirectory()) {
        return lerArquivoPop(entrada);
    }
    const arquivos = fs.readdirSync(entrada).filter(f => f.toLowerCase().endsWith('.pop'));
    arquivos.sort((a, b) => (a.toLowerCase().includes('biblioteca') ? -1 : b.toLowerCase().includes('biblioteca') ? 1 : a.localeCompare(b)));
    const linhas: string[] = [];
    for (const arq of arquivos) {
        linhas.push(...lerArquivoPop(path.join(entrada, arq)));
    }
    return linhas;
}

const programaCli = new Command();

programaCli
    .name('portugues-puro-llvm')
    .description('Compilador LLVM para Português Puro')
    .argument('<entrada>', 'Arquivo fonte (.pop) ou diretório de projeto')
    .option('-o, --saida <arquivo>', 'Gera executável nativo no caminho informado')
    .option('--emitir-ir', 'Imprime o LLVM IR gerado no stdout', false)
    .option('--emitir-lst', 'Imprime o relatório diagnóstico .lst no stdout', false)
    .option('--strict', 'Aplica restrições legadas de aninhamento de controle de fluxo', false)
    .option('--ignorar-erros', 'Prossegue com emissão mesmo diante de erros não fatais do frontend', false)
    .option('-b, --biblioteca', 'Compila como biblioteca dinâmica (.dll / .so / .dylib) com ABI C', false)
    .option('-a, --alvo <alvo>', 'Alvo de compilação (windows-x64, linux-x64, macos-arm64)')
    .action((entrada: string, opcoes: {
        saida?: string;
        emitirIr?: boolean;
        emitirLst?: boolean;
        strict?: boolean;
        ignorarErros?: boolean;
        biblioteca?: boolean;
        alvo?: string;
    }) => {
        const linhas = carregarLinhasEntrada(entrada);
        const pipeline = new PipelineResolucao();
        const resolvido = pipeline.executar(linhas, { modoEstrito: Boolean(opcoes.strict) });

        if (opcoes.emitirLst) {
            console.log(new GeradorLst().gerar(resolvido));
        }

        const alvo = opcoes.alvo ? (ALVOS[opcoes.alvo] ?? alvoPadrao()) : alvoPadrao();
        const compilador = new CompiladorLLVM({
            alvo,
            ignorarErros: Boolean(opcoes.ignorarErros),
            bibliotecaDinamica: Boolean(opcoes.biblioteca)
        });
        const ir = compilador.compilar(resolvido);

        if (opcoes.emitirIr) {
            console.log(ir);
        }

        if (opcoes.saida) {
            const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pp-llvm-'));
            const arquivoIr = path.join(tempDir, 'programa.ll');
            fs.writeFileSync(arquivoIr, ir, 'utf8');

            const runtimeC = path.join(__dirname, 'bibliotecas', 'runtime_pp.c');
            const runtimeFallback = path.join(__dirname, '..', 'fontes', 'bibliotecas', 'runtime_pp.c');
            const arquivoRuntime = fs.existsSync(runtimeC) ? runtimeC : runtimeFallback;

            const cadeia = resolverCadeiaFerramentas({ alvo: opcoes.alvo });
            const extras: string[] = [];
            if (fs.existsSync(arquivoRuntime)) {
                extras.push(arquivoRuntime);
            }
            extras.push(...flagsLigacaoDlls(resolvido.externas, alvo));
            if (opcoes.biblioteca && alvo.nome.startsWith('windows')) {
                for (const entrada of resolvido.catalogoRotinas.listarEntradas()) {
                    const texto = entrada.assinaturas[0]?.texto ?? '';
                    const sim = nomeSimboloExportado(texto, entrada.rotinaId);
                    extras.push(`-Wl,/EXPORT:${sim}`);
                }
            }

            const [cmd, args] = comandoCompilarExecutavel(cadeia, arquivoIr, opcoes.saida, extras, Boolean(opcoes.biblioteca));
            execFileSync(cmd, args, { stdio: 'inherit' });
            fs.rmSync(tempDir, { recursive: true, force: true });
        }
    });

programaCli.parse(process.argv);
