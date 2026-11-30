/** Public connectivity probe. Intentionally has no side effects or secrets. */
export default function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store, max-age=0');
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader('X-Content-Type-Options', 'nosniff');

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('Allow', 'GET, HEAD');
    return res.status(405).send('Method not allowed\n');
  }

  res.status(200);
  return res.end(req.method === 'HEAD' ? undefined : 'OK\n');
}
