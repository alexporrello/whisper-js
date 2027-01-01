import assert from 'node:assert/strict';
import {
    existsSync,
    mkdtempSync,
    readdirSync,
    readFileSync,
    rmSync,
    writeFileSync
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, mock, test } from 'node:test';
import { ensureModel } from '../dist/src/download-model.js';

let dir;
let model;

beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'whisper-js-'));
    model = join(dir, 'models', 'ggml-test.bin');
});

afterEach(() => {
    mock.restoreAll();
    rmSync(dir, { recursive: true, force: true });
});

const respondWith = (body, init) =>
    mock.method(globalThis, 'fetch', async () => new Response(body, init));

test('downloads a missing model, named after its path', async () => {
    const fetched = respondWith('model');
    await ensureModel(model);
    assert.equal(readFileSync(model, 'utf-8'), 'model');
    assert.match(fetched.mock.calls[0].arguments[0], /\/ggml-test\.bin$/);
    assert.deepEqual(readdirSync(join(dir, 'models')), ['ggml-test.bin']);
});

test('leaves nothing behind when the download fails', async () => {
    respondWith('not found', { status: 404 });
    await assert.rejects(ensureModel(model), /HTTP 404/);
    assert.equal(existsSync(model), false);
});

test('rejects a truncated download', async () => {
    respondWith('short', { headers: { 'content-length': '100' } });
    await assert.rejects(ensureModel(model), /Incomplete download/);
    assert.deepEqual(readdirSync(join(dir, 'models')), []);
});

test('replaces an empty file but keeps an existing model', async () => {
    const path = join(dir, 'ggml-test.bin');
    writeFileSync(path, '');
    const fetched = respondWith('model');
    await ensureModel(path);
    await ensureModel(path);
    assert.equal(readFileSync(path, 'utf-8'), 'model');
    assert.equal(fetched.mock.callCount(), 1);
});
