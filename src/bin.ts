#!/usr/bin/env node

import { existsSync, readdirSync, statSync } from 'fs';
import { basename, extname, join, resolve } from 'path';
import { argv } from 'process';
import { defaultModelPath, legacyModelsDir, modelsDir } from './defaults.js';
import { ensureModel } from './download-model.js';
import { help } from './help.js';
import { parseArgs, UsageError } from './parse-args.js';
import { ensureWhisperCli, transcribeWithOptions } from './transcribe.js';

const audioExtensions = ['.flac', '.mp3', '.ogg', '.wav'];

try {
    await main();
} catch (error) {
    console.error((error as Error).message);
    if (error instanceof UsageError) {
        console.error('Run whisper-js --help for usage.');
    }
    process.exitCode = 1;
}

async function main(): Promise<void> {
    const {
        help: showHelp,
        showModels,
        paths,
        options
    } = parseArgs(argv.slice(2));

    if (showHelp) {
        console.log(help);
        return;
    }

    if (showModels) {
        console.log(JSON.stringify(listModels(), null, 4));
        return;
    }

    if (paths.length !== 1) {
        throw new UsageError(
            paths.length === 0
                ? 'You must provide the path to an audio file or directory.'
                : `Expected one path, received ${paths.length}: ${paths.join(', ')}`
        );
    }

    const fsPath = resolve(paths[0]);
    if (!existsSync(fsPath)) {
        throw new UsageError(`${fsPath} does not exist.`);
    }

    const isDirectory = statSync(fsPath).isDirectory();
    if (isDirectory && options['--output-file']) {
        throw new UsageError(
            '--output-file cannot be used with a directory, because every transcript would overwrite the last.'
        );
    }
    if (!isDirectory && !isAudio(fsPath)) {
        throw new UsageError(
            `Unsupported file type: ${basename(fsPath)}. Supported types: ${audioExtensions.join(', ')}`
        );
    }

    const files = isDirectory ? findAudioFiles(fsPath) : [fsPath];
    if (files.length === 0) {
        throw new Error(`No supported audio files found in ${fsPath}.`);
    }

    // Check this first, so nobody downloads a large model they can't use yet
    ensureWhisperCli();
    await ensureModel(String(options['--model'] ?? defaultModelPath));

    if (!isDirectory) {
        transcribeWithOptions(fsPath, options);
        return;
    }

    console.log(`Transcribing ${files.length} files.`);

    // One bad file shouldn't stop the rest of the directory
    const failures: string[] = [];
    for (const file of files) {
        try {
            transcribeWithOptions(file, options);
        } catch (error) {
            console.error((error as Error).message);
            failures.push(file);
        }
    }

    if (failures.length > 0) {
        throw new Error(
            `\n${failures.length} of ${files.length} files failed:\n${failures.join('\n')}`
        );
    }
}

function isAudio(path: string): boolean {
    return audioExtensions.includes(extname(path).toLowerCase());
}

function findAudioFiles(directory: string): string[] {
    return readdirSync(directory, { recursive: true, encoding: 'utf-8' })
        .filter((path) => isAudio(path) && !basename(path).startsWith('.'))
        .map((path) => join(directory, path))
        .filter((path) => statSync(path, { throwIfNoEntry: false })?.isFile())
        .sort();
}

function listModels(): string[] {
    return [modelsDir, legacyModelsDir].filter(existsSync).flatMap((dir) =>
        readdirSync(dir)
            .filter((name) => name.endsWith('.bin'))
            .map((name) => join(dir, name))
    );
}
