import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

const source = await readFile(new URL('../public/app.js', import.meta.url), 'utf8');
const html = await readFile(new URL('../public/index.html', import.meta.url), 'utf8');
function page(fetcher) {
  const nodes = Object.fromEntries([...html.matchAll(/id="([^"]+)"/g)].map(([, id]) => [id, {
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
    window: {location:{origin:'https://my-own-instance.example'},confirm:()=>true},
    navigator: {clipboard:{writeText: async value => { copied.push(value); }}},
    fetch:fetcher, AbortSignal,
  });
  vm.runInContext(source, context);
  return {nodes, copied, async run(code) { await vm.runInContext(code, context); }};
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
