import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

const source = await readFile(new URL('../public/app.js', import.meta.url), 'utf8');
const html = await readFile(new URL('../public/index.html', import.meta.url), 'utf8');
function page(fetcher, stored = new Map()) {
  const nodes = Object.fromEntries([...html.matchAll(/id="([^"]+)"/g)].map(([, id]) => [id, {
    options: [{value:'🔵'},{value:'🎶'},{value:''}], checked: false,
    replaceChildren(...options) { this.options = options; this.value = ''; }, add(option) { this.options.push(option); },
    value: '', textContent: '', dataset: {}, disabled: false, events: {},
    addEventListener(name, fn) { this.events[name] = fn; },
    reportValidity() { return true; },
    closest() { return {}; }, focus() {},
  }]));
  nodes.agent.value = '🔵 Atlas';
  nodes.task.value = 'Test task';
  nodes.summary.value = 'Done. Tested.';
  nodes.key.value = 'private-key-never-copy';
  const copied = [];
  const context = vm.createContext({
    document: {getElementById: id => nodes[id]},
    Option: function(text, value) { this.text = text; this.value = value; },
    window: {localStorage:{getItem:k=>stored.get(k) ?? null,setItem:(k,v)=>stored.set(k,v),removeItem:k=>stored.delete(k)},location:{origin:'https://my-own-instance.example'},confirm:()=>true},
    navigator: {clipboard:{writeText: async value => { copied.push(value); }}},
    fetch:fetcher, AbortSignal,
  });
  vm.runInContext(source, context);
  return {nodes, copied, stored, async run(code) { await vm.runInContext(code, context); }};
}

test('preview uses text, prompt uses own origin and excludes entered key', async () => {
  const p = page();
  assert.match(p.nodes['prompt-text'].textContent, /https:\/\/my-own-instance.example/);
  assert.doesNotMatch(p.nodes['prompt-text'].textContent, /private-key-never-copy/);
  p.nodes.agent.value = '<script>not markup</script>';
  await p.run('refresh()');
  assert.equal(p.nodes['preview-start'].textContent, '[<script>not markup</script>] ⏳ Start');
  await p.nodes.copy.events.click();
  assert.equal(p.copied[0], p.nodes['prompt-text'].textContent);
});

test('UI start/end workflow preserves receipt and sends bearer-authenticated POST', async () => {
  const calls = [];
  const p = page(async (url, options) => {
    calls.push({url,...options});
    return {ok:true,status:200,text:async () => calls.length === 1 ? 'OK startedAt=1000\nreceipt=signed-test-receipt\n' : 'OK durationMs=1500\nendedAt=2500\n'};
  });
  await p.run("send('start')");
  assert.equal(p.nodes.receipt.value, 'signed-test-receipt');
  assert.equal(p.nodes.result.dataset.state, 'success');
  await p.run("send('end')");
  assert.equal(p.nodes.receipt.value, '');
  assert.equal(calls.length, 2);
  assert.equal(calls[0].url, '/api/notify');
  assert.equal(calls[0].method, 'POST');
  assert.equal(calls[0].headers.Authorization, 'Bearer private-key-never-copy');
  assert.equal(JSON.parse(calls[1].body).receipt, 'signed-test-receipt');
  assert.equal(p.nodes.start.disabled, false);
});

test('UI blocks missing receipt and never retries uncertain delivery', async () => {
  let calls = 0;
  const p = page(async () => {calls++;throw new Error('network failure');});
  await p.run("send('end')");
  assert.equal(calls, 0);
  await p.run("send('start')");
  assert.equal(calls, 1);
  assert.match(p.nodes.result.textContent, /Versandstatus unklar/);
  assert.equal(p.nodes.start.disabled, false);
});

test('upstream error retains recovery receipt and reports uncertainty', async () => {
  const p = page(async () => ({ok:false,status:502,text:async () => 'Telegram delivery failed\nreceipt=recoverable\n'}));
  await p.run("send('start')");
  assert.equal(p.nodes.receipt.value, 'recoverable');
  assert.equal(p.nodes.result.dataset.state, 'error');
});

test('website prompt matches reusable template and retains manually assigned names', async () => {
  const template = await readFile(new URL('../docs/agent-prompt.md', import.meta.url), 'utf8');
  const p = page();
  assert.equal(p.nodes['prompt-text'].textContent, template.trimEnd().replace('<DEINE_DEPLOYMENT_URL>', 'https://my-own-instance.example'));
  assert.match(p.nodes['prompt-text'].textContent, /bei jeder Aufgabe/);
  p.nodes.agent.value = '☀️ BOB';
  await p.run('refresh()');
  assert.match(p.nodes['prompt-text'].textContent, /Dein Benachrichtigungsname: ☀️ BOB/);
  assert.doesNotMatch(p.nodes['prompt-text'].textContent, /private-key-never-copy/);
});

test('feedback sends a question without clearing the receipt', async () => {
  let payload;
  const p = page(async (url,options) => {payload=JSON.parse(options.body);return {ok:true,status:200,text:async()=>'OK feedbackAt=1500\n'};});
  p.nodes.receipt.value='original-receipt';
  p.nodes.question.value='Welche Variante?';
  await p.run("send('feedback')");
  assert.equal(payload.event,'feedback');
  assert.equal(payload.message,'Welche Variante?');
  assert.equal(p.nodes.receipt.value,'original-receipt');
  assert.match(p.nodes.result.textContent,/Rückfrage von Telegram angenommen/);
  assert.equal(p.nodes.feedback.disabled,false);
});
test('feedback blocks empty questions without a network request', async () => {
  let calls=0;
  const p=page(async()=>{calls++;});
  p.nodes.receipt.value='receipt';
  await p.run("send('feedback')");
  assert.equal(calls,0);
  assert.match(p.nodes.result.textContent,/Rückfrage eingeben/);
});

test('secret copying is explicit and never changes preview or saves by default', async () => {
  const p = page();
  const key = 'special-key-32-characters-at-least-$&<KEY>';
  p.nodes['generator-key'].value = key;
  await p.nodes['generator-key'].events.input();
  assert.equal(p.nodes.key.value, key);
  assert.equal(p.stored.size, 0);
  await p.nodes['copy-secret'].events.click();
  assert.ok(p.copied[0].includes(`Zugriffsschlüssel: ${key}`));
  assert.ok(!p.nodes['prompt-text'].textContent.includes(key));
  await p.nodes.copy.events.click();
  assert.ok(!p.copied[1].includes(key));
});
test('opt-in key persistence reloads and opting out removes stored secret', async () => {
  const p = page();
  const key = 'persistent-test-key-at-least-32-characters';
  p.nodes['generator-key'].value = key;
  p.nodes['remember-key'].checked = true;
  await p.nodes['remember-key'].events.change();
  const loaded = page(undefined, p.stored);
  assert.equal(loaded.nodes['generator-key'].value, key);
  assert.equal(loaded.nodes.key.value, key);
  assert.equal(loaded.nodes['remember-key'].checked, true);
  loaded.nodes['remember-key'].checked = false;
  await loaded.nodes['remember-key'].events.change();
  assert.ok(![...p.stored.values()].join('').includes(key));
  assert.equal(page(undefined, p.stored).nodes['generator-key'].value, '');
});
test('emoji name favorites persist and clear only app-owned data', async () => {
  const p = page();
  p.nodes.emoji.value = '🎶';
  p.nodes['agent-name'].value = 'BRAIN MUSIC';
  await p.nodes['agent-name'].events.input();
  assert.equal(p.nodes.agent.value, '🎶 BRAIN MUSIC');
  await p.nodes['save-favorite'].events.click();
  await p.nodes['save-favorite'].events.click();
  assert.equal(p.nodes.favorites.options.length, 2);
  const loaded = page(undefined, p.stored);
  loaded.nodes.favorites.value = '🎶 BRAIN MUSIC';
  await loaded.nodes.favorites.events.change();
  assert.match(loaded.nodes['prompt-text'].textContent, /🎶 BRAIN MUSIC/);
  p.stored.set('unrelated', 'keep');
  await loaded.nodes['clear-local'].events.click();
  assert.deepEqual([...p.stored.entries()], [['unrelated', 'keep']]);
  assert.equal(loaded.nodes.favorites.options.length, 1);
  assert.equal(loaded.nodes.key.value, '');
});
test('blocked or malformed storage does not break generator', async () => {
  const bad = new Map([['agent-notify.preferences.v1', '{bad json']]);
  const p = page(undefined, bad);
  assert.match(p.nodes['storage-status'].textContent, /nicht lesbar/);
  const blocked = {get(){throw new Error('denied');},set(){throw new Error('denied');}};
  const q = page(undefined, blocked);
  q.nodes['generator-key'].value = 'test-key-at-least-32-characters-long';
  q.nodes['remember-key'].checked = true;
  await q.nodes['remember-key'].events.change();
  assert.match(q.nodes['storage-status'].textContent, /nicht verfügbar/);
  await q.nodes['copy-secret'].events.click();
  assert.equal(q.copied.length, 1);
});

test('empty favorites explain saving and enable selection only after first save', async () => {
  const p=page();
  assert.equal(p.nodes.favorites.disabled,true);
  assert.equal(p.nodes['delete-favorite'].disabled,true);
  assert.match(p.nodes['favorites-help'].textContent,/Noch keine Favoriten/);
  await p.nodes['save-favorite'].events.click();
  assert.equal(p.nodes.favorites.disabled,false);
  assert.equal(p.nodes['delete-favorite'].disabled,false);
  assert.match(p.nodes['favorites-help'].textContent,/Atlas.*Favorit/);
  await p.nodes['delete-favorite'].events.click();
  assert.equal(p.nodes.favorites.disabled,true);
  assert.equal(p.nodes['delete-favorite'].disabled,true);
});
