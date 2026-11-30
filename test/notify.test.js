import test from 'node:test';
import assert from 'node:assert/strict';
import { makeHandler, signReceipt, readReceipt, duration } from '../lib/notify.js';
const secret = 'test-secret-with-at-least-32-characters';
const env = { NOTIFY_ACCESS_KEY: secret, TELEGRAM_BOT_TOKEN: 'fake', TELEGRAM_CHAT_ID: '123' };
function setup(options = {}) {
  const messages = [];
  const handler = makeHandler({ env, now: () => 100000, uuid: () => 'test-id', fetcher: async (url, init) => {
    messages.push(JSON.parse(init.body));
    return { ok: true, json: async () => ({ ok: true }) };
  }, ...options });
  return { messages, async request(body, method = 'POST', auth = secret, url = '/') {
    const result = { headers: {} };
    await handler({ method, body, url, headers: { authorization: `Bearer ${auth}` } }, {
      setHeader(k, v) { result.headers[k] = v; },
      status(s) { result.status = s; return this; },
      send(b) { result.body = b; },
    });
    return result;
  } };
}
test('start returns a signed receipt after delivering Telegram', async () => {
  const s = setup();
  const r = await s.request({ event: 'start', task: 'Test' });
  assert.equal(r.status, 200);
  const receipt = r.body.match(/receipt=(.+)/)[1];
  assert.equal(readReceipt(receipt, secret, 100000).startedAt, 100000);
  assert.equal(s.messages[0].text, '[Agent] ⏳ Start\nTest');
  assert.equal(s.messages[0].chat_id, '123');
  assert.equal(s.messages[0].disable_notification, true);
});
test('end measures wall time from signed start and sends plain text', async () => {
  const s = setup();
  const receipt = signReceipt({ id: 'a', task: 'Task', startedAt: 1000 }, secret);
  const r = await s.request({ event: 'end', receipt, summary: '<b>One.</b> Two.' });
  assert.equal(r.status, 200);
  assert.match(r.body, /durationMs=99000/);
  assert.equal(s.messages[0].text, '[Agent] ✅ Fertig · 1m 39s\nTask\n\n<b>One.</b> Two.');
  assert.equal(s.messages[0].parse_mode, undefined);
  assert.equal(s.messages[0].disable_notification, false);
});
test('GET is opt-in, HEAD is always rejected, auth is required', async () => {
  const s = setup();
  assert.equal((await s.request({}, 'GET')).status, 405);
  assert.equal((await s.request({}, 'HEAD')).status, 405);
  assert.equal((await s.request({ event: 'start', task: 'T' }, 'POST', 'wrong')).status, 401);
  assert.equal(s.messages.length, 0);
  const g = setup({ env: { ...env, ALLOW_AGENT_GET: 'true' } });
  const query = new URLSearchParams({ event: 'start', task: 'T', key: secret });
  assert.equal((await g.request(null, 'GET', '', `/api/notify?${query}`)).status, 200);
});
test('rejects invalid inputs without Telegram calls', async () => {
  const s = setup();
  for (const body of [null, '{bad', [], {event:'unknown'}, {event:'start',task:' '}, {event:'start',task:'x'.repeat(201)}, {event:'end',summary:'ok',receipt:'forged'}, {event:'end',summary:''}]) {
    assert.equal((await s.request(body)).status, 400);
  }
  assert.equal(s.messages.length, 0);
});
test('rejects tampered, expired and future receipts', () => {
  const data = { id:'a', task:'t', startedAt:1000 };
  const receipt = signReceipt(data, secret);
  assert.throws(() => readReceipt(receipt + 'x', secret, 2000));
  assert.throws(() => readReceipt(receipt, secret, 999));
  assert.throws(() => readReceipt(receipt, secret, 8 * 86400000));
  assert.throws(() => readReceipt(receipt, 'different', 2000));
  assert.equal(duration(3661000), '1h 1m 1s');
});
test('configuration and upstream failures are safe', async () => {
  assert.equal((await setup({env:{}}).request({})).status, 503);
  for (const fetcher of [async () => {throw new Error('fake-token-secret');}, async () => ({ok:true,json:async()=>({ok:false})})]) {
    const s = setup({fetcher});
    const r = await s.request({event:'start',task:'T'});
    assert.equal(r.status, 502);
    assert.match(r.body, /receipt=/);
    assert.doesNotMatch(r.body, /fake-token-secret/);
  }
});

test('agent is signed at start and cannot be overridden at end', async () => {
  const s = setup();
  const start = await s.request({event:'start',task:'Website',agent:' 🔵 Atlas '});
  const receipt = start.body.match(/receipt=(.+)/)[1];
  assert.equal(readReceipt(receipt, secret, 100000).agent, '🔵 Atlas');
  assert.equal(s.messages[0].text, '[🔵 Atlas] ⏳ Start\nWebsite');
  await s.request({event:'end',receipt,summary:'Done. Tested.',agent:'Imposter'});
  assert.equal(s.messages[1].text, '[🔵 Atlas] ✅ Fertig · 0s\nWebsite\n\nDone. Tested.');
});
test('agent validation rejects malformed names before sending', async () => {
  const s = setup();
  for (const agent of ['', ' ', 'a'.repeat(41), 'a\nb', 'a\rb', '[Atlas]', null, 3, 'a\u2028b']) {
    assert.equal((await s.request({event:'start',task:'T',agent})).status, 400);
  }
  assert.equal(s.messages.length, 0);
  const bad = signReceipt({id:'a',task:'T',startedAt:1000,agent:'bad\nname'}, secret);
  assert.throws(() => readReceipt(bad, secret, 2000));
});
test('compact durations omit leading zero units', () => {
  assert.equal(duration(0), '0s');
  assert.equal(duration(32000), '32s');
  assert.equal(duration(134000), '2m 14s');
  assert.equal(duration(3600000), '1h 0m 0s');
});

test('GET starts are silent and GET ends use normal notifications', async () => {
  const s = setup({env:{...env, ALLOW_AGENT_GET:'true'}});
  const startQuery = new URLSearchParams({event:'start',task:'Test',key:secret});
  const start = await s.request(null, 'GET', '', `/api/notify?${startQuery}`);
  assert.equal(start.status, 200);
  const receipt = start.body.match(/receipt=(.+)/)[1];
  const endQuery = new URLSearchParams({event:'end',receipt,summary:'Done. Tested.',key:secret});
  const end = await s.request(null, 'GET', '', `/api/notify?${endQuery}`);
  assert.equal(end.status, 200);
  assert.deepEqual(s.messages.map(message => message.disable_notification), [true, false]);
});

test('feedback uses signed identity, normal notification and preserves original timing', async () => {
  const s = setup();
  const receipt = signReceipt({id:'a',task:'Website',agent:'🟣 Nova',startedAt:1000}, secret);
  const feedback = await s.request({event:'feedback',receipt,message:'Welche Variante?',agent:'Override'});
  assert.equal(feedback.status, 200);
  assert.match(feedback.body, /OK feedbackAt=100000/);
  assert.equal(s.messages[0].text, '[🟣 Nova] ❓ Braucht Rückmeldung\nWebsite\n\nWelche Variante?');
  assert.equal(s.messages[0].disable_notification, false);
  assert.equal(s.messages[0].parse_mode, undefined);
  const end = await s.request({event:'end',receipt,summary:'Done. Tested.'});
  assert.equal(end.status, 200);
  assert.match(end.body, /durationMs=99000/);
});
test('feedback validates message and receipt before delivery', async () => {
  const s = setup();
  const receipt = signReceipt({id:'a',task:'T',startedAt:1000}, secret);
  for (const message of ['', ' ', null, 12, 'a'.repeat(1201)]) {
    assert.equal((await s.request({event:'feedback',receipt,message})).status, 400);
  }
  for (const invalid of ['bad', signReceipt({id:'a',task:'T',startedAt:100001},secret)]) {
    assert.equal((await s.request({event:'feedback',receipt:invalid,message:'Question?'})).status, 400);
  }
  assert.equal((await s.request({event:'feedback',receipt,message:'Question?'},'POST','bad')).status, 401);
  assert.equal(s.messages.length, 0);
});
test('GET feedback is supported and Telegram failures are not exposed', async () => {
  const receipt = signReceipt({id:'a',task:'T',startedAt:1000},secret);
  const s = setup({env:{...env,ALLOW_AGENT_GET:'true'}});
  const query = new URLSearchParams({event:'feedback',receipt,message:'Question?',key:secret});
  assert.equal((await s.request(null,'GET','',`/api/notify?${query}`)).status, 200);
  assert.match(s.messages[0].text, /^\[Agent\] ❓/);
  const failing = setup({fetcher:async()=>{throw new Error('secret-token');}});
  const r = await failing.request({event:'feedback',receipt,message:'Question?'});
  assert.equal(r.status, 502);
  assert.doesNotMatch(r.body, /secret-token/);
});

test('GET start supplies encoded continuation paths that round-trip unchanged', async () => {
  const key = 'test-key-at-least-32-characters&^#@ +?=';
  const s = setup({env:{...env,NOTIFY_ACCESS_KEY:key,ALLOW_AGENT_GET:'true'}});
  const query = new URLSearchParams({event:'start',key,agent:'🎶 MUSIC',task:'Weiße Fläche & iOS'});
  const start = await s.request(null,'GET','',`/api/notify?${query}`);
  assert.equal(start.status,200);
  const lines = Object.fromEntries(start.body.trim().split('\n').slice(1).map(line => {
    const i=line.indexOf('=');return [line.slice(0,i),line.slice(i+1)];
  }));
  for (const [field,event,param] of [['endUrl','end','summary'],['feedbackUrl','feedback','message']]) {
    const path=lines[field];
    assert.match(path,/^\/api\/notify\?/);
    assert.ok(path.endsWith(`&${param}=`));
    const url=new URL(path,'https://example.test');
    assert.equal(url.searchParams.get('key'),key);
    assert.equal(url.searchParams.get('receipt'),lines.receipt);
    assert.equal(url.searchParams.get('event'),event);
    const response=await s.request(null,'GET','',path+encodeURIComponent('Frage? Antwort & Grüße. 🎶'));
    assert.equal(response.status,200);
  }
  assert.match(s.messages[1].text,/Frage\? Antwort & Grüße\. 🎶/);
  assert.match(s.messages[2].text,/Frage\? Antwort & Grüße\. 🎶/);
});
test('POST responses never echo keys or continuation URLs even with GET enabled', async () => {
  const s=setup({env:{...env,ALLOW_AGENT_GET:'true'}});
  const start=await s.request({event:'start',task:'T'});
  assert.equal(start.status,200);
  assert.doesNotMatch(start.body,/endUrl=|feedbackUrl=/);
  assert.ok(!start.body.includes(secret));
});
test('uncertain GET start returns recovery links without retrying Telegram', async () => {
  let calls=0;
  const s=setup({env:{...env,ALLOW_AGENT_GET:'true'},fetcher:async()=>{calls++;throw new Error('upstream');}});
  const query=new URLSearchParams({event:'start',key:secret,task:'T'});
  const result=await s.request(null,'GET','',`/api/notify?${query}`);
  assert.equal(result.status,502);
  assert.match(result.body,/\nendUrl=\/api\/notify\?/);
  assert.match(result.body,/\nfeedbackUrl=\/api\/notify\?/);
  assert.equal(calls,1);
});
