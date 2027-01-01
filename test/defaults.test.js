import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
    cpSync,
    mkdirSync,
    mkdtempSync,
    realpathSync,
    rmSync,
    writeFileSync
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, test } from 'node:test';

let dir;
let cache;
let legacy;

// Run a copy of the package, so the real models folders aren't involved
beforeEach(() => {
    dir = realpathSync(mkdtempSync(join(tmpdir(), 'whisper-js-')));
    cache = join(dir, 'home', '.cache', 'whisper-js');
    legacy = join(dir, 'package', 'models');
    mkdirSync(join(dir, 'package'));
    writeFileSync(join(dir, 'package', 'package.json'), '{"type":"module"}');
    for (const name of [
        'bin',
        'defaults',
        'download-model',
        'help',
        'parse-args',
        'transcribe'
    ]) {
        cpSync(`dist/src/${name}.js`, join(dir, 'package', `${name}.js`));
    }
});

afterEach(() => rmSync(dir, { recursive: true, force: true }));

function saveModel(folder, content = 'model') {
    mkdirSync(folder, { recursive: true });
    const path = join(folder, 'ggml-medium.bin');
    writeFileSync(path, content);
    return path;
}

function node(args, env = {}) {
    const home = join(dir, 'home');
    const result = spawnSync(process.execPath, args, {
        cwd: join(dir, 'package'),
        encoding: 'utf-8',
        env: {
            ...process.env,
            HOME: home,
            USERPROFILE: home,
            XDG_CACHE_HOME: '',
            ...env
        }
    });
    assert.equal(result.status, 0, result.stderr);
    return result.stdout.trim();
}

const defaultModel = (env) =>
    node(
        [
            '--input-type=module',
            '-e',
            "import { defaultModelPath } from './defaults.js'; console.log(defaultModelPath);"
        ],
        env
    );

test('saves models in the cache folder', () => {
    assert.equal(defaultModel(), join(cache, 'ggml-medium.bin'));
    assert.equal(
        defaultModel({ XDG_CACHE_HOME: join(dir, 'xdg') }),
        join(dir, 'xdg', 'whisper-js', 'ggml-medium.bin')
    );
});

test('uses a model in the old folder unless the cache has one', () => {
    const oldModel = saveModel(legacy);
    assert.equal(defaultModel(), oldModel);
    const newModel = saveModel(cache);
    assert.equal(defaultModel(), newModel);
});

test('ignores an empty model in the old folder', () => {
    saveModel(legacy, '');
    assert.equal(defaultModel(), join(cache, 'ggml-medium.bin'));
});

test('--showModels lists both folders', () => {
    assert.deepEqual(JSON.parse(node(['bin.js', '--showModels'])), []);
    const models = [saveModel(cache), saveModel(legacy)];
    assert.deepEqual(JSON.parse(node(['bin.js', '--showModels'])), models);
});
