import test from 'node:test';
import assert from 'node:assert/strict';
import handler from '../api/ping.js';

function request(method) {
  const result = { headers: {} };
  const res = {
    setHeader(name, value) { result.headers[name] = value; },
    status(code) { result.status = code; return this; },
    send(body) { result.body = body; return this; },
    end(body) { result.body = body; return this; },
  };
  handler({ method }, res);
  return result;
}

test('GET returns a readable, uncached OK response', () => {
  const result = request('GET');
  assert.equal(result.status, 200);
  assert.equal(result.body, 'OK\n');
  assert.equal(result.headers['Content-Type'], 'text/plain; charset=utf-8');
  assert.match(result.headers['Cache-Control'], /no-store/);
});

test('HEAD returns headers without a body', () => {
  const result = request('HEAD');
  assert.equal(result.status, 200);
  assert.equal(result.body, undefined);
});

test('other methods are rejected', () => {
  for (const method of ['POST', 'PUT', 'DELETE', 'OPTIONS']) {
    const result = request(method);
    assert.equal(result.status, 405);
    assert.equal(result.headers.Allow, 'GET, HEAD');
  }
});
