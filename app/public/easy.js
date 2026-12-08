// Simple view of the Travel Rule pilot: one step at a time, plain words. Same API and safeguards
// as the detailed view. Values are rendered with textContent only.

const TOKEN = document.querySelector('meta[name="session-token"]').content;
let EXPLORER = 'https://sepolia.etherscan.io';
let SEPOLIA = false;
const $ = (id) => document.getElementById(id);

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

// Pretend people. The three letters differ only in how much they say about the sender.
const BASE = {
  originatorFirstName: 'Test', originatorLastName: 'Muster (synthetic)',
  beneficiaryFirstName: 'Probe', beneficiaryLastName: 'Beispiel (synthetic)', amount: '0.0001',
  street: '', buildingNumber: '', town: '', country: '', dateOfBirth: '', placeOfBirth: '', nationalId: '', customerId: '',
};
const LETTERS = {
  full: { street: 'Teststrasse', buildingNumber: '1', town: 'Zurich', country: 'CH', nationalId: 'X0000000', customerId: 'CUST-0001' },
  short: { customerId: 'CUST-0001' },
  empty: {},
};
const state = { letter: 'full', bank: null, transferId: null };

function say(n, headline, kind = '', details = []) {
  const p = $(`say-${n}`);
  p.replaceChildren(document.createTextNode(headline), ...details.map((d) => {
    const s = document.createElement('small');
    if (typeof d === 'string') s.textContent = d; else s.append(...d);
    return s;
  }));
  p.className = `answer ${kind}`;
}

function link(hash, label) {
  const a = document.createElement('a');
  a.href = `${EXPLORER}/tx/${hash}`; a.target = '_blank'; a.rel = 'noopener noreferrer';
  a.textContent = label;
  return a;
}

function go(step) {
  for (let i = 1; i <= 5; i += 1) {
    $(`dot-${i}`).className = `dot${i < step ? ' done' : i === step ? ' now' : ''}`;
    $(`step-${i}`).hidden = i > step;
  }
  $('again').hidden = step === 1;
  $(`step-${step}`).scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function lock(on) { document.querySelectorAll('button').forEach((b) => { b.disabled = on; }); }
async function busy(fn) { lock(true); try { await fn(); } finally { lock(false); } }

const form = () => ({ ...BASE, ...LETTERS[state.letter], to: state.bank });
const missingOf = (checks) => checks.filter((c) => !c.complete).flatMap((c) => c.missing);

function choose(group, attr, value) {
  group.querySelectorAll('.choice').forEach((b) => {
    const on = b.dataset[attr] === value;
    b.classList.toggle('on', on);
    b.setAttribute('aria-checked', String(on));
  });
}

function reset() {
  state.transferId = null;
  for (let i = 1; i <= 5; i += 1) say(i, '');
  go(1);
}

document.querySelectorAll('[data-letter]').forEach((b) => {
  b.onclick = () => { state.letter = b.dataset.letter; choose(b.parentElement, 'letter', state.letter); reset(); };
});

$('write').onclick = () => busy(async () => {
  try {
    const { checks } = await api('check', form());
    const swiss = checks[0];
    const eu = checks[1];
    if (!swiss.complete) {
      say(1, '✗ This letter is missing something. The law says it cannot be sent.', 'no', [`Missing: ${swiss.missing.join('; ')}`, 'Try the full letter.']);
      return;
    }
    if (eu && !eu.complete) {
      say(1, '⚠ Good enough for Switzerland, but the bank in Germany will want more.', 'warn', [`Germany also needs: ${eu.missing.join('; ')}`, 'You can still send it and see what the bank says.']);
    } else {
      say(1, '✓ The letter has everything it needs.', 'yes');
    }
    go(2);
  } catch (e) { say(1, e.message, 'no'); }
});

$('lock').onclick = () => busy(async () => {
  say(2, 'Locking…', 'wait');
  try {
    const r = await api('transfers', form());
    if (r.blocked) { say(2, '✗ Not sent: the letter is missing something.', 'no', [r.blocked]); return; }
    state.transferId = r.transferId;
    say(2, '✓ Locked and sent. Only the receiving bank has the key.', 'yes', [`Letter number ${r.transferId}`]);
    go(3);
  } catch (e) { say(2, e.message, 'no'); }
});

$('answer').onclick = () => busy(async () => {
  say(3, 'The bank is reading…', 'wait');
  try {
    const r = await api(`transfers/${state.transferId}/receive`, {});
    if (r.blocked) { say(3, r.blocked, 'no'); return; }
    if (r.receipt.decision !== 'accepted') {
      say(3, '👎 The bank said no. So the money stays home.', 'no', [`They need: ${missingOf(r.receipt.checks).join('; ')}`, 'Start again with the full letter.']);
      return;
    }
    say(3, '👍 The bank said yes and signed its note.', 'yes', ['The note says "accepted" and has no names in it.']);
    if (SEPOLIA) go(4);
    else { say(4, 'Practice mode: no test money moves without Sepolia (see README).', 'wait'); go(5); }
  } catch (e) { say(3, e.message, 'no'); }
});

$('send').onclick = () => busy(async () => {
  say(4, 'Sending the money, then saving the fingerprint… this takes about half a minute.', 'wait');
  try {
    const r = await api(`transfers/${state.transferId}/execute`, {});
    if (r.blocked) { say(4, r.blocked, 'no'); return; }
    const [tx, anchor] = r.txs ?? [];
    const parts = [];
    if (tx) parts.push([link(tx, 'see the money transfer')]);
    if (anchor) parts.push([link(anchor, 'see the saved fingerprint')]);
    say(4, '✓ Money sent and fingerprint saved.', 'yes', parts);
    go(5);
  } catch (e) { say(4, `Something went wrong: ${e.message}. Press the button again.`, 'no'); }
});

$('check').onclick = () => busy(async () => {
  say(5, 'Checking…', 'wait');
  try {
    const rows = (await api('audit', {})).filter((x) => x.ok !== null);
    if (!rows.length) { say(5, 'Nothing to check yet: no money has moved.', 'wait', ['No letter was opened.']); return; }
    const good = rows.filter((x) => x.ok).length;
    if (good === rows.length) say(5, `🎉 All good! ${good} of ${rows.length} transfers had a good letter.`, 'yes', ['And nobody opened a single letter to check it.']);
    else say(5, `${good} of ${rows.length} transfers are fine. Some need a look.`, 'no', rows.filter((x) => !x.ok).map((x) => `${x.transferId}: ${x.findings.join('; ')}`));
  } catch (e) { say(5, e.message, 'no'); }
});

$('again').onclick = reset;

const cfg = await api('config');
EXPLORER = cfg.explorer;
const s = await api('status');
SEPOLIA = Boolean(s.sepolia);
$('banks').replaceChildren(...s.receivers.map((r) => {
  const b = document.createElement('button');
  b.className = 'choice'; b.dataset.bank = r.id; b.setAttribute('role', 'radio');
  const t = document.createElement('b'); t.textContent = r.country === 'CH' ? '🇨🇭 Bank in Switzerland' : '🇩🇪 Bank in Germany';
  const sm = document.createElement('small'); sm.textContent = r.name;
  b.append(t, sm);
  b.onclick = () => { state.bank = r.id; choose($('banks'), 'bank', r.id); reset(); };
  return b;
}));
state.bank = s.receivers[0].id;
choose($('banks'), 'bank', state.bank);
$('mode').textContent = SEPOLIA ? 'Test money on the Sepolia test network.' : 'Practice mode: no test money moves.';
go(1);
