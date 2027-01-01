import { spawnSync } from 'child_process';
import { statSync } from 'fs';
import { defaultOptions, type WhisperOptions } from './defaults.js';
import { parseOptions } from './parse-args.js';

/** File extensions whisper-cli appends for each output option. */
const outputExtensions: Record<string, string> = {
    '--output-txt': '.txt',
    '--output-srt': '.srt',
    '--output-vtt': '.vtt',
    '--output-lrc': '.lrc',
    '--output-csv': '.csv',
    '--output-json': '.json',
    '--output-json-full': '.json'
};

/**
 * Transcribe a file using the whisper-js defaults plus any overrides.
 * Throws if the arguments are invalid or the transcription fails.
 * @param fsPath Path to the audio file
 * @param args Overrides, e.g. '--language', 'es', '--no-output-srt'
 */
export function transcribe(fsPath: string, ...args: string[]): void {
    transcribeWithOptions(fsPath, parseOptions(args));
}

export function transcribeWithOptions(
    fsPath: string,
    overrides: WhisperOptions
): void {
    const options = { ...defaultOptions, ...overrides };
    const outputs = expectedOutputs(fsPath, options);
    const before = outputs.map(modifiedAt);

    console.log(`Transcribing ${fsPath}`);
    const { error, status, signal } = spawnSync(
        'whisper-cli',
        ['-f', fsPath, ...toCliArgs(options)],
        { stdio: 'inherit' }
    );

    if (error) {
        throw describeSpawnError(error);
    }

    if (status !== 0) {
        throw new Error(
            `whisper-cli failed on ${fsPath} (${signal ? `signal ${signal}` : `exit code ${status}`})`
        );
    }

    // whisper-cli exits 0 even when it can't read the audio or write the
    // output, so confirm that each output file was actually (re)written.
    const missing = outputs.filter((path, i) => {
        const after = modifiedAt(path);
        return after === undefined || after === before[i];
    });
    if (missing.length > 0) {
        throw new Error(`whisper-cli did not write ${missing.join(', ')}`);
    }
}

/** Throws if whisper-cli can't be run. */
export function ensureWhisperCli(): void {
    const { error } = spawnSync('whisper-cli', ['--help'], {
        stdio: 'ignore'
    });
    if (error) {
        throw describeSpawnError(error);
    }
}

function describeSpawnError(error: Error): Error {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
        return error;
    }
    return new Error(
        'whisper-cli was not found in your PATH.\n\nInstall whisper.cpp with Homebrew:\n    brew install whisper-cpp\n\nOr build it from source:\n    https://github.com/ggml-org/whisper.cpp'
    );
}

/** Convert options to whisper-cli arguments, omitting any set to false. */
export function toCliArgs(options: WhisperOptions): string[] {
    return Object.entries(options).flatMap(([key, value]) => {
        if (typeof value === 'boolean') {
            return value ? [key] : [];
        }
        return [key, value];
    });
}

function expectedOutputs(fsPath: string, options: WhisperOptions): string[] {
    // Language detection exits before anything is transcribed
    if (options['--detect-language']) {
        return [];
    }

    const base = options['--output-file'] || fsPath;
    const paths = Object.entries(outputExtensions)
        .filter(([option]) => options[option])
        .map(([, extension]) => `${base}${extension}`);
    return [...new Set(paths)];
}

function modifiedAt(path: string): number | undefined {
    return statSync(path, { throwIfNoEntry: false })?.mtimeMs;
}
