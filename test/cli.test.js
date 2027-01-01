import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
    existsSync,
    mkdirSync,
    mkdtempSync,
    readFileSync,
    rmSync,
    writeFileSync
} from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join, resolve } from 'node:path';
import { afterEach, beforeEach, test } from 'node:test';

const bin = resolve('dist/src/bin.js');
const index = resolve('dist/src/index.js');

// Stands in for whisper-cli. Like the real one, it exits 0 without writing
// anything when it can't read the audio.
const stub = `#!${process.execPath}
const fs = require('fs');
const args = process.argv.slice(2);
if (args.includes('--help')) process.exit(0);
fs.appendFileSync('calls.log', JSON.stringify(args) + '\\n');
if (process.env.STUB_EXIT) process.exit(Number(process.env.STUB_EXIT));
const file = args[args.indexOf('-f') + 1];
if (file.includes('bad')) process.exit(0);
if (args.includes('--output-txt')) fs.writeFileSync(file + '.txt', 'text');
if (args.includes('--output-srt')) fs.writeFileSync(file + '.srt', 'text');
`;

let dir;

beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'whisper-js-'));
    mkdirSync(join(dir, 'stub'));
    writeFileSync(join(dir, 'stub', 'whisper-cli'), stub, { mode: 0o755 });
    write('model.bin', 'model');
    write('a.mp3');
});

afterEach(() => rmSync(dir, { recursive: true, force: true }));

const write = (path, content = '') => writeFileSync(join(dir, path), content);

const node = (args, env = {}) =>
    spawnSync(process.execPath, args, {
        cwd: dir,
        encoding: 'utf-8',
        env: {
            ...process.env,
            PATH: join(dir, 'stub') + delimiter + process.env.PATH,
            ...env
        }
    });

const run = (args, env) => node([bin, '-m', 'model.bin', ...args], env);

const calls = () =>
    existsSync(join(dir, 'calls.log'))
        ? readFileSync(join(dir, 'calls.log'), 'utf-8')
              .trim()
              .split('\n')
              .map((line) => JSON.parse(line))
        : [];

test('applies the defaults and overrides', () => {
    assert.equal(run(['a.mp3', '--language', 'es']).status, 0);
    const [args] = calls();
    assert.equal(args[args.indexOf('--language') + 1], 'es');
    assert.equal(args[args.indexOf('--beam-size') + 1], '2');
    assert.ok(args.includes('--output-txt'));
    assert.ok(args.includes('--output-srt'));
    assert.ok(!args.includes('--no-fallback'));
});

test('does not pass --no-output-srt on to whisper-cli', () => {
    assert.equal(run(['a.mp3', '--no-output-srt']).status, 0);
    const [args] = calls();
    assert.ok(args.includes('--output-txt'));
    assert.ok(!args.some((arg) => arg.includes('output-srt')));
});

test('library calls get the same defaults', () => {
    const script = `import { transcribe } from ${JSON.stringify(index)};
        transcribe('a.mp3', '--no-output-txt');`;
    const result = node(['--input-type=module', '-e', script]);
    assert.equal(result.status, 0, result.stderr);
    const [args] = calls();
    assert.match(args[args.indexOf('--model') + 1], /ggml-medium\.bin$/);
    assert.ok(args.includes('--output-srt'));
    assert.ok(!args.includes('--output-txt'));
});

test('fails when whisper-cli fails, is missing or writes nothing', () => {
    const failed = run(['a.mp3'], { STUB_EXIT: '3' });
    assert.equal(failed.status, 1);
    assert.match(failed.stderr, /exit code 3/);

    const missing = run(['a.mp3'], { PATH: join(dir, 'empty') });
    assert.equal(missing.status, 1);
    assert.match(missing.stderr, /not found in your PATH/);

    // Checked before downloading a model
    const noModel = node([bin, '-m', 'none.bin', 'a.mp3'], {
        PATH: join(dir, 'empty')
    });
    assert.match(noModel.stderr, /not found in your PATH/);
    assert.doesNotMatch(noModel.stdout, /Downloading/);

    // A transcript from an earlier run doesn't count
    write('bad.mp3');
    write('bad.mp3.txt', 'old');
    const unreadable = run(['bad.mp3']);
    assert.equal(unreadable.status, 1);
    assert.match(unreadable.stderr, /did not write .*bad\.mp3\.txt/);
});

test('a bad file does not stop the rest of a directory', () => {
    mkdirSync(join(dir, 'x[1]', 'sub'), { recursive: true });
    write('x[1]/bad.mp3');
    write('x[1]/b.MP3');
    write('x[1]/sub/c.wav');
    write('x[1]/note.txt');
    const result = run(['x[1]']);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /1 of 3 files failed/);
    assert.equal(calls().length, 3);
});

test('rejects bad input without running whisper-cli', () => {
    mkdirSync(join(dir, 'audio'));
    write('audio/a.mp3');
    write('note.txt');
    for (const args of [
        [],
        ['missing.mp3'],
        ['note.txt'],
        ['a.mp3', 'audio'],
        ['a.mp3', '--bogus'],
        ['audio', '--output-file', 'out']
    ]) {
        assert.equal(run(args).status, 1, args.join(' '));
    }
    assert.deepEqual(calls(), []);
});

test('--help and --showModels succeed', () => {
    assert.match(run(['--help']).stdout, /^usage:/);
    const models = run(['--showModels']);
    assert.equal(models.status, 0);
    assert.ok(Array.isArray(JSON.parse(models.stdout)));
});
