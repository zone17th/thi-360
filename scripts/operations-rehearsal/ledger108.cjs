const { createServer } = require('node:http');
const { appendFileSync, readFileSync, existsSync } = require('node:fs');
const file = '/ledger/commands';
const commands = new Map([
  ['10800000000040008000000000000006', 10000],
  ['10800000000040008000000000000036', 6000],
]);
const sendKey = process.env.ROLL_LEDGER_KEY, queryKey = process.env.ROLL_QUERY_KEY;
if (!sendKey || !queryKey || sendKey === queryKey) throw Error('Require separate send and lookup credentials');
appendFileSync(file, '');
createServer((req, res) => {
  if (req.method === 'GET' && req.url === '/health') { res.end('ok'); return; }
  if (req.method === 'GET' && req.url === '/commands' && req.headers.authorization === sendKey) { res.end(readFileSync(file)); return; }
  const lookup = /^\/receipts\/([0-9a-f]{32})$/.exec(req.url);
  if (req.method === 'GET' && lookup && req.headers.authorization === queryKey) {
    const rows = readFileSync(file, 'utf8').trimEnd().split('\n').map(line => line.split(' ')).filter(([id]) => id === lookup[1]);
    console.log(JSON.stringify({lookup:lookup[1],matches:rows.length,amountVnd:rows.length===1?Number(rows[0][1]):null}));
    if (rows.length !== 1) { res.writeHead(rows.length ? 409 : 404).end(); return; }
    res.writeHead(200, {'Content-Type':'application/json'}).end(JSON.stringify({
      requestId:rows[0][0], amountVnd:Number(rows[0][1]), providerState:'RECEIVED',
    }));
    return;
  }
  if (req.method !== 'POST' || req.headers.authorization !== sendKey || existsSync('/ledger/fenced')) { res.writeHead(403).end(); return; }
  if (req.url === '/fence') { appendFileSync('/ledger/fenced','closed', { flag:'wx', flush:true }); res.writeHead(204).end(); return; }
  const ref = /^\/commands\/([0-9a-f]{32})$/.exec(req.url)?.[1];
  if (!commands.has(ref)) { res.writeHead(404).end(); return; }
  appendFileSync(file, ref+' '+commands.get(ref)+'\n', { flush: true });
  res.writeHead(201).end();
}).listen(8737,'0.0.0.0');
