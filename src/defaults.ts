import { statSync } from 'fs';
import { homedir } from 'os';
import { join } from 'path';

export type WhisperOptions = Record<string, string | boolean>;

/** Outside the package, so that updating it doesn't delete the models. */
export const modelsDir = join(
    process.env.XDG_CACHE_HOME || join(homedir(), '.cache'),
    'whisper-js'
);

/** Where models used to be saved. Any still there are used, not re-downloaded. */
export const legacyModelsDir = join(import.meta.dirname, 'models');

export const defaultModelPath = findModel('ggml-medium.bin');

/** Options passed to whisper-cli unless the caller overrides them. */
export const defaultOptions: Readonly<WhisperOptions> = {
    '--model': defaultModelPath,
    '--language': 'en',
    '--temperature': '0.1',
    '--best-of': '2',
    '--beam-size': '2',
    '--word-thold': '0.01',
    '--entropy-thold': '2.4',
    '--logprob-thold': '-1.0',
    '--output-txt': true,
    '--output-srt': true
};

function findModel(name: string): string {
    const path = join(modelsDir, name);
    const legacyPath = join(legacyModelsDir, name);
    return !hasContent(path) && hasContent(legacyPath) ? legacyPath : path;
}

function hasContent(path: string): boolean {
    return Boolean(statSync(path, { throwIfNoEntry: false })?.size);
}
