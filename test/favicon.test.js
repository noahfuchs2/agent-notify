import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('homepage links a self-contained scalable favicon', async () => {
  const html = await readFile(new URL('../public/index.html', import.meta.url), 'utf8');
  const svg = await readFile(new URL('../public/favicon.svg', import.meta.url), 'utf8');
  assert.match(html, /<link rel="icon" type="image\/svg\+xml" href="\/favicon.svg">/);
  assert.match(svg, /viewBox="0 0 64 64"/);
  assert.match(svg, /<title>Agent Notify<\/title>/);
  assert.doesNotMatch(svg, /<(?:script|image|foreignObject)\b|\bhref=/i);
});
