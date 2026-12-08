// Workflow and interface with a simulated Sepolia (transfers, TravelRuleAnchor): sending, receipts,
// transfer only after acceptance, anchoring, audit, request protection. Synthetic data only, no
// network. Needs Node.js 24.7 or later (ML-KEM-768).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { request } from 'node:http';
import { Store } from '../../app/store.js';
import { TravelRuleService, weiOf } from '../../app/service.js';
import { createApp } from '../../app/server.js';

const FROM = '0xD629Fe69B0a3B8Fce5f190f690B3E8E81179cBf9';
const TO = '0x94620CC4104Bb58dc74Eb3cAe43f1A2F31c30A60';
const ANCHOR = `0x${'a'.repeat(40)}`;

class FakeSepolia {
  txs = {}; anchored = {}; sent = []; failAnchor = false;
  async transfer(account, to, wei) {
    const h = `0x${String(Object.keys(this.txs).length + 1).padStart(64, '0')}`;
    this.txs[h] = { account, to, wei: String(wei) };
    this.sent.push('transfer');
    return h;
  }
  async send(account, to, sig, [txHash, commitment]) {
    if (this.failAnchor) throw new Error('Error: nonce too low');
    this.anchored[txHash] = commitment;
    this.sent.push('anchor');
    return `0x${'f'.repeat(63)}${this.sent.length}`;
  }
  async call(to, sig, [txHash]) { return this.anchored[txHash] ?? `0x${'0'.repeat(64)}`; }
  async txSucceeded(h) { return Boolean(this.txs[h]); }
}

const form = {
  originatorFirstName: 'Test', originatorLastName: 'Muster (synthetic)', street: 'Teststrasse', buildingNumber: '1', town: 'Zurich', country: 'CH',
  dateOfBirth: '', placeOfBirth: '', nationalId: 'X0000000', customerId: 'CUST-0001',
  beneficiaryFirstName: 'Probe', beneficiaryLastName: 'Beispiel (synthetic)', to: 'vasp-ch-b', amount: '0.0001',
};

async function start({ sepolia = true } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'ctr-test-'));
  const cast = new FakeSepolia();
  const chain = sepolia ? { cast, anchorAccount: 'pilot-admin', originatorAccount: 'pilot-holder-a', originatorWallet: FROM, beneficiaryWallet: TO, anchor: ANCHOR } : null;
  const app = createApp({ service: new TravelRuleService({ store: new Store(dir), chain }) });
  const port = await app.listen(0);
  const call = async (path, body, headers = {}) => {
    const res = await fetch(`http://127.0.0.1:${port}${path}`, {
      method: body === undefined ? 'GET' : 'POST',
      headers: { 'X-Session-Token': app.token, 'Content-Type': 'application/json', ...headers },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { status: res.status, body: await res.json() };
  };
  return { app, call, cast, dir, port };
}

function everythingOnDisk(dir) {
  const out = [];
  const walk = (d) => readdirSync(d, { withFileTypes: true }).forEach((f) => (f.isDirectory() ? walk(join(d, f.name)) : out.push(readFileSync(join(d, f.name), 'utf8'))));
  walk(dir);
  return out.join('\n');
}

test('message, accepted receipt, transfer, anchor, clean audit; nothing in clear on disk', async () => {
  const { app, call, cast, dir } = await start();
  try {
    const { transferId, commitment } = (await call('/api/transfers', form)).body;
    assert.match((await call(`/api/transfers/${transferId}/execute`, {})).body.blocked, /not accepted/);
    const r = (await call(`/api/transfers/${transferId}/receive`, {})).body;
    assert.equal(r.receipt.decision, 'accepted');
    assert.equal(r.message.originator.accountNumber[0], FROM);
    assert.match((await call(`/api/transfers/${transferId}/receive`, {})).body.blocked, /Already received/);

    assert.equal((await call(`/api/transfers/${transferId}/execute`, {})).body.txs.length, 2);
    const [txHash] = Object.keys(cast.txs);
    assert.deepEqual(cast.txs[txHash], { account: 'pilot-holder-a', to: TO, wei: '100000000000000' });
    assert.equal(cast.anchored[txHash], `0x${commitment}`);
    assert.match((await call(`/api/transfers/${transferId}/execute`, {})).body.blocked, /Already sent/);

    assert.deepEqual((await call('/api/audit', {})).body, [{ transferId, txHash, ok: true, findings: [] }]);
    const disk = everythingOnDisk(dir);
    for (const secret of ['Muster', 'Teststrasse', 'X0000000', 'CUST-0001', 'Beispiel']) assert.ok(!disk.includes(secret), secret);
  } finally { await app.close(); }
});

test('the German receiver rejects a Swiss-complete message; no transfer can follow', async () => {
  const { app, call, cast } = await start();
  try {
    const de = { ...form, to: 'casp-de', street: '', town: '', nationalId: '' };
    const checks = (await call('/api/check', de)).body.checks;
    assert.deepEqual(checks.map((c) => c.complete), [true, false]);
    const { transferId } = (await call('/api/transfers', de)).body;
    const r = (await call(`/api/transfers/${transferId}/receive`, {})).body;
    assert.equal(r.receipt.decision, 'rejected');
    assert.match((await call(`/api/transfers/${transferId}/execute`, {})).body.blocked, /not accepted/);
    assert.equal(cast.sent.length, 0);
    assert.match((await call('/api/audit', {})).body[0].findings[0], /not executed/);
  } finally { await app.close(); }
});

test('an incomplete message is never sent', async () => {
  const { app, call } = await start();
  try {
    const r = (await call('/api/transfers', { ...form, originatorLastName: '', customerId: '', street: '', town: '', nationalId: '' })).body;
    assert.match(r.blocked, /Incomplete under Swiss law/);
    assert.match(r.blocked, /originator.name/);
    assert.equal((await call('/api/status')).body.transfers.length, 0);
  } finally { await app.close(); }
});

test('a failed anchoring keeps the transfer and anchors on the next try, without a second transfer', async () => {
  const { app, call, cast } = await start();
  try {
    const { transferId } = (await call('/api/transfers', form)).body;
    await call(`/api/transfers/${transferId}/receive`, {});
    cast.failAnchor = true;
    assert.match((await call(`/api/transfers/${transferId}/execute`, {})).body.error, /nonce too low/);
    assert.match((await call('/api/audit', {})).body[0].findings.join(), /no commitment anchored/);
    cast.failAnchor = false;
    assert.equal((await call(`/api/transfers/${transferId}/execute`, {})).body.txs.length, 1);
    assert.deepEqual(cast.sent, ['transfer', 'anchor']);
    assert.equal((await call('/api/audit', {})).body[0].ok, true);
  } finally { await app.close(); }
});

test('the audit flags an altered receipt', async () => {
  const { app, call, dir } = await start();
  try {
    const { transferId } = (await call('/api/transfers', form)).body;
    await call(`/api/transfers/${transferId}/receive`, {});
    await call(`/api/transfers/${transferId}/execute`, {});
    const file = join(dir, 'transfers', `${transferId}.json`);
    const t = JSON.parse(readFileSync(file, 'utf8'));
    t.receipt.receivedAt = '2020-01-01T00:00:00.000Z';
    writeFileSync(file, JSON.stringify(t));
    assert.match((await call('/api/audit', {})).body[0].findings.join(), /signature invalid/);
  } finally { await app.close(); }
});

test('without Sepolia, messages and receipts work and no transfer is attempted', async () => {
  const { app, call } = await start({ sepolia: false });
  try {
    const { transferId } = (await call('/api/transfers', form)).body;
    assert.equal((await call(`/api/transfers/${transferId}/receive`, {})).body.receipt.decision, 'accepted');
    assert.match((await call(`/api/transfers/${transferId}/execute`, {})).body.blocked, /Sepolia is off/);
  } finally { await app.close(); }
});

test('amounts and fields are validated before anything is stored', async () => {
  assert.equal(weiOf('0.0001'), 100000000000000n);
  assert.equal(weiOf('0.001'), 10n ** 15n);
  for (const bad of ['0', '0.0011', '1', '-0.1', '1e-4', 'abc', '']) assert.throws(() => weiOf(bad), undefined, bad);
  const { app, call } = await start();
  try {
    for (const bad of [{ ...form, to: 'casp-xx' }, { ...form, country: 'Switzerland' }, { ...form, dateOfBirth: '1.1.1980' }, { ...form, originatorLastName: '<b>' }, { ...form, amount: '5' }]) {
      assert.equal((await call('/api/transfers', bad)).status, 400);
    }
    assert.equal((await call('/api/transfers/tr-unknown/receive', {})).status, 400);
    assert.equal((await call('/api/status')).body.transfers.length, 0);
  } finally { await app.close(); }
});

test('requests without the session token, or for another host, are refused', async () => {
  const { app, call, port } = await start();
  try {
    assert.equal((await call('/api/status', undefined, { 'X-Session-Token': 'x' })).status, 403);
    const status = await new Promise((resolve, reject) => {
      request({ host: '127.0.0.1', port, path: '/api/status', headers: { Host: 'evil.example', 'X-Session-Token': app.token } }, (r) => { r.resume(); resolve(r.statusCode); }).on('error', reject).end();
    });
    assert.equal(status, 421);
  } finally { await app.close(); }
});

test('the simple view is served with the session token, under the same strict headers', async () => {
  const { app, port } = await start();
  try {
    const page = await fetch(`http://127.0.0.1:${port}/easy`);
    const html = await page.text();
    assert.equal(page.status, 200);
    assert.ok(html.includes(app.token));
    assert.match(page.headers.get('content-security-policy'), /script-src 'self'/);
    assert.ok(!/style="|<script>/.test(html), 'no inline style or script, so the policy can stay strict');
    for (const f of ['/easy.js', '/easy.css']) assert.equal((await fetch(`http://127.0.0.1:${port}${f}`)).status, 200);
  } finally { await app.close(); }
});
