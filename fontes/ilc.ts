#!/usr/bin/env node
import * as fs from 'fs';
import { Command } from 'commander';
import { PipelineResolucao } from '@designliquido/portugues-puro/fontes/resolvedor/pipeline-resolucao';
import { GeradorLst } from '@designliquido/portugues-puro/fontes/resolvedor/gerador-lst';
import { ALVOS, alvoPadrao } from './alvos';
import { CompiladorLLVM } from './compilador-llvm';

const programaCli = new Command();

programaCli
    .name('portugues-puro-llvm')
    .description('Compilador LLVM para Português Puro')
    .argument('<arquivo>', 'Arquivo fonte (.pop)')
    .option('--emitir-ir', 'Imprime o LLVM IR gerado no stdout', false)
    .option('--emitir-lst', 'Imprime o relatório diagnóstico .lst no stdout', false)
    .option('--strict', 'Aplica restrições legadas de aninhamento de controle de fluxo', false)
    .option('-a, --alvo <alvo>', 'Alvo de compilação (windows-x64, linux-x64, macos-arm64)')
    .action((arquivo: string, opcoes: { emitirIr?: boolean; emitirLst?: boolean; strict?: boolean; alvo?: string }) => {
        const conteudo = fs.readFileSync(arquivo, 'utf-8').split(/\r?\n/);
        const pipeline = new PipelineResolucao();
        const resolvido = pipeline.executar(conteudo, { modoEstrito: Boolean(opcoes.strict) });

        if (opcoes.emitirLst) {
            console.log(new GeradorLst().gerar(resolvido));
        }

        const alvo = opcoes.alvo ? (ALVOS[opcoes.alvo] ?? alvoPadrao()) : alvoPadrao();
        const compilador = new CompiladorLLVM({ alvo });
        const ir = compilador.compilar(resolvido);

        if (opcoes.emitirIr) {
            console.log(ir);
        }
    });

programaCli.parse(process.argv);
