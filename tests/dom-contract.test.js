import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

test('every statically referenced DOM id exists in index.html', async () => {
  const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
  const sourceFiles = [
    '../src/main.js',
    '../src/game/controller.js',
    '../src/ui/ui-controller.js',
    '../src/debug/debug-overlay.js',
  ];
  const sources = await Promise.all(sourceFiles.map((path) => readFile(new URL(path, import.meta.url), 'utf8')));
  const ids = new Set([...html.matchAll(/\bid="([^"]+)"/g)].map((match) => match[1]));
  const references = new Set(sources.flatMap((source) => [
    ...source.matchAll(/(?:byId|document\.getElementById)\(['"]([^'"]+)['"]\)/g),
  ].map((match) => match[1])));
  for (const id of references) assert.ok(ids.has(id), `Missing DOM element #${id}`);
});

test('browser entry point uses a local ES module and no remote resources', async () => {
  const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
  assert.match(html, /<script type="module" src="src\/main\.js"><\/script>/);
  assert.doesNotMatch(html, /(?:src|href)="https?:\/\//);
});
