// Encrypted exchange, signed receipts and the auditor's check, with synthetic data only.
// Needs Node.js 24.7 or later (ML-KEM-768 in node:crypto).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateInstitutionKeys, prepare, receive, readOwnCopy, verifyReceipt, audit, regimesFor } from '../src/index.js';

const CH_A = { id: 'vasp-ch-a', country: 'CH' };
const CH_B = { id: 'vasp-ch-b', country: 'CH' };
const DE = { id: 'casp-de', country: 'DE' };
const keys = { [CH_A.id]: generateInstitutionKeys(), [CH_B.id]: generateInstitutionKeys(), [DE.id]: generateInstitutionKeys() };

const person = (extra = {}) => ({ naturalPerson: { name: { nameIdentifier: [{ primaryIdentifier: 'Muster', secondaryIdentifier: 'Test', nameIdentifierType: 'LEGL' }] }, ...extra } });
const message = (originatorExtra) => ({
  originator: { originatorPersons: [person(originatorExtra)], accountNumber: ['0x1111111111111111111111111111111111111111'] },
  beneficiary: { beneficiaryPersons: [person()], accountNumber: ['0x2222222222222222222222222222222222222222'] },
  transfer: { asset: 'ETH (Sepolia)', amount: '0.0001' },
});
const swissOnly = message({ customerIdentification: 'CUST-0001' });
const full = message({
  geographicAddress: [{ addressType: 'HOME', streetName: 'Teststrasse', buildingNumber: '1', townName: 'Zürich', country: 'CH' }],
  nationalIdentification: { nationalIdentifier: 'X0000000', nationalIdentifierType: 'CCPT', countryOfIssue: 'CH' },
  customerIdentification: 'CUST-0001',
});
const ID = 'tr-00112233aabbccdd';

function send(msg, to, transferId = ID) {
  return prepare({ transferId, message: msg, from: CH_A, to, originatorKeys: keys[CH_A.id].publicKeys, beneficiaryKeys: keys[to.id].publicKeys });
}

test('Swiss rules always apply; EU rules too when the receiver is in the EU', () => {
  assert.equal(regimesFor('CH').length, 1);
  assert.equal(regimesFor('DE').length, 2);
  assert.equal(regimesFor('LI').length, 1);
});

test('an incomplete message is not sent under Swiss law', () => {
  const r = send(message({}), CH_B);
  assert.match(r.blocked, /Incomplete under Swiss law/);
  assert.equal(r.envelope, undefined);
});

test('a Swiss receiver accepts, the receipt is signed and holds no personal data', () => {
  const p = send(swissOnly, CH_B);
  assert.ok(!JSON.stringify(p.envelope).includes('Muster'));
  const r = receive({ envelope: p.envelope, institution: CH_B, privateKeys: keys[CH_B.id].privateKeys });
  assert.deepEqual(r.message, swissOnly);
  assert.equal(r.receipt.decision, 'accepted');
  assert.equal(r.receipt.commitment, p.commitment);
  assert.ok(!JSON.stringify(r.receipt).includes('Muster'));
  assert.equal(verifyReceipt(r.receipt, keys[CH_B.id].publicKeys), true);
  assert.equal(verifyReceipt({ ...r.receipt, decision: 'accepted', commitment: '0'.repeat(64) }, keys[CH_B.id].publicKeys), false);
  assert.equal(verifyReceipt(r.receipt, keys[DE.id].publicKeys), false);
  assert.deepEqual(readOwnCopy({ ownCopy: p.ownCopy, transferId: ID, institution: CH_A, privateKeys: keys[CH_A.id].privateKeys }), swissOnly);
});

test('an EU receiver rejects what Swiss law allows but the EU regulation does not, and names the fields', () => {
  const p = send(swissOnly, DE);
  assert.equal(p.checks[1].complete, false);
  const r = receive({ envelope: p.envelope, institution: DE, privateKeys: keys[DE.id].privateKeys });
  assert.equal(r.receipt.decision, 'rejected');
  assert.match(r.receipt.checks[1].missing.join(), /address with country/);
  const ok = receive({ envelope: send(full, DE).envelope, institution: DE, privateKeys: keys[DE.id].privateKeys });
  assert.equal(ok.receipt.decision, 'accepted');
});

test('only the addressed institution can read the message, and only for this transfer', () => {
  const p = send(swissOnly, CH_B);
  assert.throws(() => receive({ envelope: p.envelope, institution: DE, privateKeys: keys[DE.id].privateKeys }), /another institution/);
  assert.throws(() => receive({ envelope: { ...p.envelope, to: DE.id }, institution: DE, privateKeys: keys[DE.id].privateKeys }));
  assert.throws(() => receive({ envelope: { ...p.envelope, transferId: 'tr-ffffffffffffffff' }, institution: CH_B, privateKeys: keys[CH_B.id].privateKeys }));
  assert.throws(() => receive({ envelope: { ...p.envelope, commitment: 'ab'.repeat(32) }, institution: CH_B, privateKeys: keys[CH_B.id].privateKeys }), /does not match its commitment/);
});

test('the auditor checks a transfer without reading it', () => {
  const p = send(swissOnly, CH_B);
  const { receipt } = receive({ envelope: p.envelope, institution: CH_B, privateKeys: keys[CH_B.id].privateKeys });
  const pub = keys[CH_B.id].publicKeys;
  assert.deepEqual(audit({ receipt, beneficiaryPublicKeys: pub, anchored: `0x${p.commitment}`, txSucceeded: true }), { ok: true, findings: [] });
  assert.match(audit({ receipt, beneficiaryPublicKeys: pub, anchored: `0x${'cd'.repeat(32)}`, txSucceeded: true }).findings.join(), /differs/);
  assert.match(audit({ receipt, beneficiaryPublicKeys: pub, anchored: null, txSucceeded: false }).findings.join(), /no commitment.*not found/);
  const rejected = receive({ envelope: send(swissOnly, DE).envelope, institution: DE, privateKeys: keys[DE.id].privateKeys }).receipt;
  assert.match(audit({ receipt: rejected, beneficiaryPublicKeys: keys[DE.id].publicKeys, anchored: `0x${rejected.commitment}`, txSucceeded: true }).findings.join(), /did not accept/);
});
