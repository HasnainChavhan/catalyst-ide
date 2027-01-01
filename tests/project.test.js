import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addFiles, project, context, supported } from '../src/project.js';
import { protect, unlock } from '../src/vault.js';
import { runTeam } from '../src/review.js';
const file = {
  fileName: 'index.js',
  code: 'import {price} from "./price"',
  language: 'javascript',
};
const old = JSON.stringify({ ...file, tasks: [] });
const state = project(old);

test('legacy state and bounded multi-file backups', () => {
  assert.deepEqual(project(JSON.stringify(state)), state);
  assert.throws(() => addFiles(state, [file]));
  for (const fileName of [
    '../x.js',
    '/x.js',
    'secrets.json',
    '.env',
    'dist/app.js',
    'credentials.json',
  ]) {
    assert.equal(supported(fileName), false);
    assert.throws(() => addFiles(state, [{ ...file, fileName }]));
  }
  assert.throws(() =>
    addFiles(state, [{ ...file, fileName: 'x', code: 'X'.repeat(100001) }]),
  );
});
test('context includes relevant files with paths and excludes unrelated ones', () => {
  const next = addFiles(state, [
    { ...file, fileName: 'price.js', code: 'export const price=1' },
    { ...file, fileName: 'other.ts', code: 'let n=2' },
  ]);
  const selection = context({ ...next, active: file.fileName }, 'price');
  assert.deepEqual(
    selection.map((f) => f.path),
    ['index.js', 'price.js'],
  );
});
test('encrypted backups reject wrong passphrase and altered contents', async () => {
  const bytes = new Uint8Array(
    await (await protect(old, 'long test passphrase')).arrayBuffer(),
  );
  assert.equal(await unlock(bytes, 'long test passphrase'), old);
  await assert.rejects(unlock(bytes, 'different passphrase'));
  bytes[40] ^= 1;
  await assert.rejects(unlock(bytes, 'long test passphrase'));
});
test('model adapter passes plan to developer and candidate to reviewer, releases sessions', async () => {
  const prompts = [];
  let disposed = 0;
  const api = {
    create: async () => ({
      destroy() {
        disposed++;
      },
      async prompt(p) {
        prompts.push(p);
        return ['new plan', 'const x=2', 'test note'][prompts.length - 1];
      },
    }),
  };
  const result = await runTeam(
    api,
    context(state, ''),
    'edit',
    new AbortController().signal,
    () => {},
  );
  assert.equal(disposed, 3);
  assert.equal(result.candidate, 'const x=2');
  assert.match(prompts[1], /new plan/);
  assert.match(prompts[2], /const x=2/);
});
