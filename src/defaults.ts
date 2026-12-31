import { join } from 'path';

export type WhisperOptions = Record<string, string | boolean>;

export const modelsDir = join(import.meta.dirname, 'models');
export const defaultModelPath = join(modelsDir, 'ggml-medium.bin');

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
