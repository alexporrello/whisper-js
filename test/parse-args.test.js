import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseArgs, UsageError } from '../dist/src/parse-args.js';

test('accepts the path before or after options', () => {
    for (const argv of [
        ['a.mp3', '--language', 'es'],
        ['-l', 'es', 'a.mp3'],
        ['--language=es', 'a.mp3']
    ]) {
        const { paths, options } = parseArgs(argv);
        assert.deepEqual(paths, ['a.mp3']);
        assert.deepEqual(options, { '--language': 'es' });
    }
});

test('accepts negative numbers', () => {
    const { options } = parseArgs(['--logprob-thold', '-0.5', '-mc', '-1']);
    assert.deepEqual(options, {
        '--logprob-thold': '-0.5',
        '--max-context': '-1'
    });
});

test('treats --vad and similar flags as booleans', () => {
    const { paths, options } = parseArgs([
        '--vad',
        '--carry-initial-prompt',
        '--print-confidence',
        'a.mp3'
    ]);
    assert.deepEqual(paths, ['a.mp3']);
    assert.deepEqual(options, {
        '--vad': true,
        '--carry-initial-prompt': true,
        '--print-confidence': true
    });
});

test('turns default outputs off', () => {
    assert.deepEqual(parseArgs(['--no-output-txt']).options, {
        '--output-txt': false
    });
});

test('only shows help for the help flags', () => {
    assert.equal(parseArgs(['-h']).help, true);
    assert.equal(parseArgs(['--help']).help, true);
    assert.equal(parseArgs(['helpers/help.mp3']).help, false);
});

test('treats everything after -- as a path', () => {
    assert.deepEqual(parseArgs(['--', '-a.mp3']).paths, ['-a.mp3']);
});

test('rejects invalid arguments and names the option', () => {
    for (const [argv, message] of [
        [['--bogus'], /--bogus/],
        [['--language'], /--language/],
        [['--language', '--vad'], /--language/],
        [['--threads', 'many'], /--threads/],
        [['--vad=yes'], /--vad/]
    ]) {
        assert.throws(
            () => parseArgs(argv),
            (e) => e instanceof UsageError && message.test(e.message)
        );
    }
});
