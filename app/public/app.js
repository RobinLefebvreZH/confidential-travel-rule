// Local interface for the Confidential Travel Rule pilot. Values are rendered with textContent only.

const TOKEN = document.querySelector('meta[name="session-token"]').content;
let EXPLORER = 'https://sepolia.etherscan.io';

async function api(path, body) {
  const res = await fetch(`/api/${path}`, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { 'X-Session-Token': TOKEN, 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || `Error ${res.status}`);
  return data;
}

function el(tag, text, attrs = {}) {
  const e = document.createElement(tag);
  if (text !== undefined) e.textContent = text;
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  return e;
}

const $ = (id) => document.getElementById(id);
const txLink = (hash) => el('a', `${hash.slice(0, 10)}…`, { href: `${EXPLORER}/tx/${hash}`, target: '_blank', rel: 'noopener noreferrer' });
const code = (text) => { const td = el('td'); td.append(el('code', text)); return td; };
const cellWith = (node) => { const td = el('td'); td.append(node); return td; };
const eth = (wei) => `${(Number(BigInt(wei)) / 1e18).toString()} ETH`;

function say(id, parts, kind = '') {
  const node = $(id);
  node.replaceChildren(...parts.map((p) => (typeof p === 'string' ? document.createTextNode(p) : p)));
  node.className = `status ${kind}`;
}

function withTxs(prefix, txs = []) {
  const parts = [prefix];
  txs.forEach((t, i) => { parts.push(i ? ', ' : ' ', txLink(t)); });
  return parts;
}

async function busy(fn) {
  const all = document.querySelectorAll('button');
  all.forEach((b) => { b.disabled = true; });
  try { await fn(); } finally { all.forEach((b) => { b.disabled = false; }); }
}

function fill(table, rows, empty) {
  $(table).querySelector('tbody').replaceChildren(...rows);
  $(table).hidden = rows.length === 0;
  if (empty) $(empty).hidden = rows.length > 0;
}

function showChecks(checks) {
  $('checks').replaceChildren(...checks.flatMap((c) => [el('dt', c.regime), el('dd', c.complete ? 'complete' : `missing: ${c.missing.join('; ')}`, { class: c.complete ? 'done' : 'refused' })]));
  $('checks').hidden = false;
}

const form = () => Object.fromEntries(new FormData($('message-form')).entries());

async function render() {
  const s = await api('status');
  const sel = $('message-form').elements.to;
  if (!sel.options.length) sel.replaceChildren(...s.receivers.map((r) => el('option', r.name, { value: r.id })));
  $('sepolia').textContent = s.sepolia
    ? `Transfers go from ${s.sepolia.from} to ${s.sepolia.to}; commitments are anchored in ${s.sepolia.anchor}.`
    : 'Sepolia is off: messages, checks and receipts run locally, without transfers (README).';

  fill('public-table', s.transfers.filter((t) => t.txHash).map((t) => {
    const tr = el('tr');
    tr.append(cellWith(txLink(t.txHash)), code(`0x${t.commitment.slice(0, 20)}…`), cellWith(t.anchorTx ? txLink(t.anchorTx) : document.createTextNode('no')));
    return tr;
  }));

  fill('transfer-table', s.transfers.map((t) => {
    const tr = el('tr');
    const receipt = t.decision ? el('span', t.decision === 'accepted' ? 'accepted, signed' : `rejected, signed: ${t.missing.join('; ')}`, { class: t.decision === 'accepted' ? 'done' : 'refused' }) : el('span', 'not opened yet');
    const transfer = t.txHash ? txLink(t.txHash) : el('span', `${eth(t.wei)}, not sent`);
    const actions = el('td', undefined, { class: 'actions' });
    if (!t.decision) {
      const b = el('button', 'open and answer');
      b.onclick = () => busy(async () => {
        say('beneficiary-status', ['The receiving institution decrypts the message, recomputes its commitment and checks it under its rules…']);
        try {
          const r = await api(`transfers/${t.transferId}/receive`, {});
          if (r.blocked) { say('beneficiary-status', [r.blocked], 'error'); return; }
          const p = r.message.originator.originatorPersons[0].naturalPerson;
          const b2 = r.message.beneficiary.beneficiaryPersons[0].naturalPerson;
          const n = (x) => (x?.name?.nameIdentifier?.[0] ? `${x.name.nameIdentifier[0].secondaryIdentifier ?? ''} ${x.name.nameIdentifier[0].primaryIdentifier}`.trim() : 'missing');
          const a = p.geographicAddress?.[0];
          $('message').replaceChildren(...[
            ['Message', t.transferId], ['Originator', n(p)], ['Address', a ? [a.streetName, a.buildingNumber, a.townName, a.country].filter(Boolean).join(' ') : 'missing'],
            ['Birth', p.dateAndPlaceOfBirth ? `${p.dateAndPlaceOfBirth.dateOfBirth ?? ''} ${p.dateAndPlaceOfBirth.placeOfBirth ?? ''}`.trim() : 'missing'],
            ['Passport', p.nationalIdentification?.nationalIdentifier ?? 'missing'], ['Customer number', p.customerIdentification ?? 'missing'],
            ['From address', r.message.originator.accountNumber[0]], ['Beneficiary', n(b2)], ['To address', r.message.beneficiary.accountNumber[0]],
            ['Amount', `${r.message.transfer.amount} ${r.message.transfer.asset}`], ['Decision', r.receipt.decision],
          ].flatMap(([k, v]) => [el('dt', k), el('dd', v)]));
          $('message').hidden = false;
          say('beneficiary-status', [r.receipt.decision === 'accepted' ? 'Accepted and signed. The message is shown to the receiving institution only, once, and not stored in clear.' : `Rejected and signed: ${r.receipt.checks.flatMap((c) => c.missing).join('; ')}. The originator must not send the transfer.`], r.receipt.decision === 'accepted' ? 'ok' : 'error');
          await render();
        } catch (e) { say('beneficiary-status', [e.message], 'error'); }
      });
      actions.append(b);
    } else if (t.decision === 'accepted' && !t.anchorTx && s.sepolia) {
      const b = el('button', t.txHash ? 'anchor the commitment' : 'send the transfer and anchor');
      b.onclick = () => busy(async () => {
        say('beneficiary-status', [t.txHash ? 'Anchoring the commitment with the transaction hash…' : `Sending ${eth(t.wei)} on Sepolia, then anchoring the commitment with the transaction hash…`]);
        try {
          const r = await api(`transfers/${t.transferId}/execute`, {});
          if (r.blocked) say('beneficiary-status', [r.blocked], 'error');
          else say('beneficiary-status', withTxs('Transfer sent and commitment anchored:', r.txs), 'ok');
          await render();
        } catch (e) { say('beneficiary-status', [e.message], 'error'); await render(); }
      });
      actions.append(b);
    }
    tr.append(code(t.transferId), el('td', t.to), cellWith(receipt), cellWith(transfer), actions);
    return tr;
  }), 'no-transfers');
}

$('check').onclick = () => busy(async () => {
  try { showChecks((await api('check', form())).checks); say('originator-status', ['']); } catch (e) { say('originator-status', [e.message], 'error'); }
});

$('message-form').onsubmit = (ev) => {
  ev.preventDefault();
  return busy(async () => {
    say('originator-status', ['Checking, committing, then encrypting the message for the receiving institution (X25519 + ML-KEM-768)…']);
    try {
      const r = await api('transfers', form());
      showChecks(r.checks);
      if (r.blocked) say('originator-status', [r.blocked], 'error');
      else say('originator-status', [`Message ${r.transferId} encrypted and sent. Commitment ${r.commitment.slice(0, 16)}…`], 'ok');
      $('message').hidden = true;
      await render();
    } catch (e) { say('originator-status', [e.message], 'error'); }
  });
};

$('audit').onclick = () => busy(async () => {
  say('auditor-status', ['Checking signatures, anchored commitments and transactions…']);
  try {
    const rows = await api('audit', {});
    fill('audit-table', rows.map((r) => {
      const tr = el('tr');
      tr.append(code(r.transferId), el('td', r.ok === null ? 'not executed' : r.ok ? 'compliant' : 'finding', { class: r.ok ? 'done' : r.ok === false ? 'refused' : '' }), el('td', r.findings.join('; ') || 'none'));
      return tr;
    }));
    const done = rows.filter((r) => r.ok !== null);
    if (!done.length) say('auditor-status', ['No executed transfer to audit yet. No message was decrypted.']);
    else say('auditor-status', [`${done.filter((r) => r.ok).length} of ${done.length} executed transfer(s) compliant. No message was decrypted.`], done.every((r) => r.ok) ? 'ok' : 'error');
  } catch (e) { say('auditor-status', [e.message], 'error'); }
});

EXPLORER = (await api('config')).explorer;
await render();
