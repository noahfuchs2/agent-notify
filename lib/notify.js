import { createHmac, timingSafeEqual, randomUUID } from 'node:crypto';

export function equal(a, b) {
  const x = Buffer.from(a || '');
  const y = Buffer.from(b || '');
  return x.length === y.length && timingSafeEqual(x, y);
}
function signature(value, secret) {
  return createHmac('sha256', secret).update(value).digest('base64url');
}
export function signReceipt(data, secret) {
  const payload = Buffer.from(JSON.stringify(data)).toString('base64url');
  return `${payload}.${signature(payload, secret)}`;
}
function validAgent(value) {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= 40 && !/[\p{Cc}\p{Zl}\p{Zp}\[\]]/u.test(value);
}
export function readReceipt(token, secret, now) {
  if (typeof token !== 'string' || token.length > 4096) throw new Error('invalid');
  const parts = token.split('.');
  if (parts.length !== 2 || !equal(parts[1], signature(parts[0], secret))) throw new Error('invalid');
  const data = JSON.parse(Buffer.from(parts[0], 'base64url').toString());
  if (!Number.isSafeInteger(data.startedAt) || data.startedAt > now || now - data.startedAt > 7 * 86400000 || typeof data.task !== 'string' || data.task.length > 200 || typeof data.id !== 'string') throw new Error('invalid');
  if (data.agent !== undefined && !validAgent(data.agent)) throw new Error('invalid');
  return data;
}
export function duration(ms) {
  const seconds = Math.floor(ms / 1000);
  return [seconds >= 3600 ? `${Math.floor(seconds / 3600)}h` : '', seconds >= 60 ? `${Math.floor(seconds / 60) % 60}m` : '', `${seconds % 60}s`].filter(Boolean).join(' ');
}
export function makeHandler({ env = process.env, fetcher = fetch, now = Date.now, uuid = randomUUID } = {}) {
  return async function handler(req, res) {
    res.setHeader('Cache-Control', 'no-store, max-age=0');
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    const reply = (status, text) => res.status(status).send(text + '\n');
    const getEnabled = env.ALLOW_AGENT_GET === 'true';
    if (req.method !== 'POST' && !(req.method === 'GET' && getEnabled)) {
      res.setHeader('Allow', getEnabled ? 'POST, GET' : 'POST');
      return reply(405, 'Method not allowed');
    }
    const secret = env.NOTIFY_ACCESS_KEY;
    if (!secret || secret.length < 32 || !env.TELEGRAM_BOT_TOKEN || !env.TELEGRAM_CHAT_ID) return reply(503, 'Server configuration incomplete');
    let input;
    try {
      input = req.method === 'GET' ? Object.fromEntries(new URL(req.url, 'https://local.invalid').searchParams) : req.body;
      if (typeof input === 'string') {
        if (input.length > 10000) return reply(413, 'Request too large');
        input = JSON.parse(input);
      }
      if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error();
    } catch { return reply(400, 'Invalid request'); }
    const auth = req.method === 'GET' ? input.key : req.headers?.authorization?.replace(/^Bearer /, '');
    if (typeof auth !== 'string' || !equal(auth, secret)) return reply(401, 'Unauthorized');
    const timestamp = now();
    // Relative paths avoid trusting Host/forwarded headers. Only the explicitly
    // enabled GET transport returns credential-bearing continuation links.
    const receiptDetails = value => {
      let details = `receipt=${value}`;
      if (req.method === 'GET' && getEnabled) {
        const link = (event, field) => `/api/notify?${new URLSearchParams({ event, key: secret, receipt: value })}&${field}=`;
        details += `\nendUrl=${link('end', 'summary')}\nfeedbackUrl=${link('feedback', 'message')}`;
      }
      return details;
    };
    let receipt, text, result;
    if (input.event === 'start') {
      if (typeof input.task !== 'string' || !input.task.trim() || input.task.length > 200) return reply(400, 'Task required (max 200 characters)');
      const agent = input.agent === undefined ? 'Agent' : input.agent;
      if (!validAgent(agent)) return reply(400, 'Agent must be a single-line name (max 40 characters, no brackets)');
      const data = { id: uuid(), startedAt: timestamp, task: input.task.trim(), agent: agent.trim() };
      receipt = signReceipt(data, secret);
      text = `[${data.agent}] ⏳ Start\n${data.task}`;
      result = `OK startedAt=${timestamp}\n${receiptDetails(receipt)}`;
    } else if (input.event === 'feedback') {
      if (typeof input.message !== 'string' || !input.message.trim() || input.message.length > 1200) return reply(400, 'Message required (max 1200 characters)');
      let data;
      try { data = readReceipt(input.receipt, secret, timestamp); }
      catch { return reply(400, 'Invalid or expired receipt'); }
      text = `[${data.agent ?? 'Agent'}] ❓ Braucht Rückmeldung\n${data.task}\n\n${input.message.trim()}`;
      result = `OK feedbackAt=${timestamp}`;
    } else if (input.event === 'end') {
      if (typeof input.summary !== 'string' || !input.summary.trim() || input.summary.length > 1200) return reply(400, 'Summary required (max 1200 characters)');
      let data;
      try { data = readReceipt(input.receipt, secret, timestamp); }
      catch { return reply(400, 'Invalid or expired receipt'); }
      const elapsed = timestamp - data.startedAt;
      text = `[${data.agent ?? 'Agent'}] ✅ Fertig · ${duration(elapsed)}\n${data.task}\n\n${input.summary.trim()}`;
      result = `OK durationMs=${elapsed}\nendedAt=${timestamp}`;
    } else return reply(400, 'Event must be start, feedback or end');
    try {
      const response = await fetcher(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: env.TELEGRAM_CHAT_ID,
          text,
          disable_notification: input.event === 'start',
        }),
        signal: AbortSignal.timeout(8000),
      });
      const body = await response.json();
      if (!response.ok || body.ok !== true) throw new Error();
    } catch {
      // Never return/log upstream errors: they may contain the bot token.
      return reply(502, `Telegram delivery failed or uncertain; retry may duplicate messages${receipt ? `\n${receiptDetails(receipt)}` : ''}`);
    }
    return reply(200, result);
  };
}
