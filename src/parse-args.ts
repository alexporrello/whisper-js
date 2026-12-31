import type { WhisperOptions } from './defaults.js';

export interface WhisperJsArg {
    arg: string;
    alias?: string;
    type: 'number' | 'boolean' | 'string';
}

export interface ParsedArgs {
    help: boolean;
    showModels: boolean;
    paths: string[];
    /** Only the options that were passed; defaults are not included. */
    options: WhisperOptions;
}

/** The user passed invalid arguments. */
export class UsageError extends Error {}

const possibleArgs: WhisperJsArg[] = [
    { arg: '--threads', alias: '-t', type: 'number' },
    { arg: '--processors', alias: '-p', type: 'number' },
    { arg: '--offset-t', alias: '-ot', type: 'number' },
    { arg: '--offset-n', alias: '-on', type: 'number' },
    { arg: '--duration', alias: '-d', type: 'number' },
    { arg: '--max-context', alias: '-mc', type: 'number' },
    { arg: '--max-len', alias: '-ml', type: 'number' },
    { arg: '--best-of', alias: '-bo', type: 'number' },
    { arg: '--beam-size', alias: '-bs', type: 'number' },
    { arg: '--audio-ctx', alias: '-ac', type: 'number' },
    { arg: '--word-thold', alias: '-wt', type: 'number' },
    { arg: '--entropy-thold', alias: '-et', type: 'number' },
    { arg: '--logprob-thold', alias: '-lpt', type: 'number' },
    { arg: '--no-speech-thold', alias: '-nth', type: 'number' },
    { arg: '--temperature', alias: '-tp', type: 'number' },
    { arg: '--temperature-inc', alias: '-tpi', type: 'number' },
    { arg: '--vad-threshold', alias: '-vt', type: 'number' },
    { arg: '--vad-min-speech-duration-ms', alias: '-vspd', type: 'number' },
    { arg: '--vad-min-silence-duration-ms', alias: '-vsd', type: 'number' },
    { arg: '--vad-max-speech-duration-s', alias: '-vmsd', type: 'number' },
    { arg: '--vad-speech-pad-ms', alias: '-vp', type: 'number' },
    { arg: '--vad-samples-overlap', alias: '-vo', type: 'number' },
    { arg: '--split-on-word', alias: '-sow', type: 'boolean' },
    { arg: '--debug-mode', alias: '-debug', type: 'boolean' },
    { arg: '--translate', alias: '-tr', type: 'boolean' },
    { arg: '--diarize', alias: '-di', type: 'boolean' },
    { arg: '--tinydiarize', alias: '-tdrz', type: 'boolean' },
    { arg: '--no-fallback', alias: '-nf', type: 'boolean' },
    { arg: '--output-txt', alias: '-otxt', type: 'boolean' },
    { arg: '--output-vtt', alias: '-ovtt', type: 'boolean' },
    { arg: '--output-srt', alias: '-osrt', type: 'boolean' },
    { arg: '--output-lrc', alias: '-olrc', type: 'boolean' },
    { arg: '--output-words', alias: '-owts', type: 'boolean' },
    { arg: '--output-csv', alias: '-ocsv', type: 'boolean' },
    { arg: '--output-json', alias: '-oj', type: 'boolean' },
    { arg: '--output-json-full', alias: '-ojf', type: 'boolean' },
    { arg: '--no-prints', alias: '-np', type: 'boolean' },
    { arg: '--print-special', alias: '-ps', type: 'boolean' },
    { arg: '--print-colors', alias: '-pc', type: 'boolean' },
    { arg: '--print-progress', alias: '-pp', type: 'boolean' },
    { arg: '--no-timestamps', alias: '-nt', type: 'boolean' },
    { arg: '--detect-language', alias: '-dl', type: 'boolean' },
    { arg: '--log-score', alias: '-ls', type: 'boolean' },
    { arg: '--no-gpu', alias: '-ng', type: 'boolean' },
    { arg: '--flash-attn', alias: '-fa', type: 'boolean' },
    { arg: '--no-flash-attn', alias: '-nfa', type: 'boolean' },
    { arg: '--suppress-nst', alias: '-sns', type: 'boolean' },
    { arg: '--output-file', alias: '-of', type: 'string' },
    { arg: '--language', alias: '-l', type: 'string' },
    { arg: '--font-path', alias: '-fp', type: 'string' },
    { arg: '--model', alias: '-m', type: 'string' },
    { arg: '--vad-model', alias: '-vm', type: 'string' },
    { arg: '--ov-e-device', alias: '-oved', type: 'string' },
    { arg: '--dtw', alias: '-dtw', type: 'string' },
    { arg: '--print-confidence', type: 'boolean' },
    { arg: '--carry-initial-prompt', type: 'boolean' },
    { arg: '--vad', type: 'boolean' },
    { arg: '--prompt', type: 'string' },
    { arg: '--suppress-regex', type: 'string' },
    { arg: '--grammar', type: 'string' },
    { arg: '--grammar-rule', type: 'string' },
    { arg: '--grammar-penalty', type: 'number' }
];

/** whisper-js options that turn off an output that is on by default. */
const negatedArgs: Record<string, string> = {
    '--no-output-txt': '--output-txt',
    '--no-output-srt': '--output-srt'
};

/**
 * Parse command line arguments. Options and paths can be in any order, and
 * values can be passed as `--option value` or `--option=value`.
 * @param argv The arguments, without the node and script paths
 */
export function parseArgs(argv: string[]): ParsedArgs {
    const parsed: ParsedArgs = {
        help: false,
        showModels: false,
        paths: [],
        options: {}
    };

    for (let i = 0; i < argv.length; i++) {
        const token = argv[i];

        // Everything after -- is a path, even if it starts with a dash
        if (token === '--') {
            parsed.paths.push(...argv.slice(i + 1));
            break;
        }

        if (!token.startsWith('-')) {
            parsed.paths.push(token);
            continue;
        }

        const equals = token.indexOf('=');
        const name = equals === -1 ? token : token.slice(0, equals);
        const inlineValue = equals === -1 ? undefined : token.slice(equals + 1);

        const known = possibleArgs.find(
            ({ arg, alias }) => name === arg || name === alias
        );

        if (known && known.type !== 'boolean') {
            const value = inlineValue ?? argv[++i];
            validateValue(known, value, inlineValue !== undefined);
            parsed.options[known.arg] = value;
            continue;
        }

        if (inlineValue !== undefined && (known || name in negatedArgs)) {
            throw new UsageError(`${name} does not take a value.`);
        }

        if (known) {
            parsed.options[known.arg] = true;
        } else if (name in negatedArgs) {
            parsed.options[negatedArgs[name]] = false;
        } else if (token === '--help' || token === '-h') {
            parsed.help = true;
        } else if (token === '--showModels') {
            parsed.showModels = true;
        } else {
            throw new UsageError(`Unknown option: ${name}`);
        }
    }

    return parsed;
}

/** Parse arguments that may only contain whisper options. */
export function parseOptions(args: string[]): WhisperOptions {
    const { help, showModels, paths, options } = parseArgs(args);
    if (help || showModels || paths.length > 0) {
        throw new UsageError(
            `Expected only whisper options, received: ${args.join(' ')}`
        );
    }
    return options;
}

function validateValue(
    { arg, type }: WhisperJsArg,
    value: string | undefined,
    inline: boolean
): asserts value is string {
    if (value === undefined || value === '') {
        throw new UsageError(`You must provide a value for ${arg}.`);
    }

    if (type === 'number') {
        if (!Number.isFinite(Number(value))) {
            throw new UsageError(`${arg} expects a number, received ${value}.`);
        }
    } else if (!inline && value.startsWith('-')) {
        throw new UsageError(
            `A value was expected for ${arg}, received ${value}. If that is the value, use ${arg}=${value}`
        );
    }
}
