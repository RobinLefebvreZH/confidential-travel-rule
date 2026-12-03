// The travel rule exchange between two institutions, and the auditor's check.
//
// Originator: checks completeness, refuses to send an incomplete message under Swiss law,
// commits to the message with a secret salt, and seals message and salt to the beneficiary
// institution (and to itself, for its own records). Nothing leaves in clear.
// Beneficiary: opens the message, recomputes the commitment, checks completeness under its own
// rules, and signs a receipt: accepted or rejected, with the names of missing fields, never data.
// Auditor: with the receipt, the beneficiary's public key and the anchored commitment, checks that a
// transfer carried a complete message, without reading it.

import { generateKeyPairSync, createPrivateKey, createPublicKey, sign, verify } from 'node:crypto';
import { canonicalize } from './canonical.js';
import { checkSwiss, checkEU } from './completeness.js';
import { commitMessage } from './commitment.js';
import { generateRecipientKeys, seal, open } from './kem.js';

const ID = /^tr-[0-9a-f]{16}$/;
const aad = (transferId, to) => `travel-rule:${transferId}:${to}`;

// Which rules a receiving institution applies: Swiss rules always (the originator is Swiss in this
// pilot), plus the EU Transfer of Funds Regulation when the receiver is in an EU member state.
// EEA states outside the EU are left out until the Regulation's status there is checked.
const EU = new Set(['AT', 'BE', 'BG', 'CY', 'CZ', 'DE', 'DK', 'EE', 'ES', 'FI', 'FR', 'GR', 'HR', 'HU', 'IE', 'IT', 'LT', 'LU', 'LV', 'MT', 'NL', 'PL', 'PT', 'RO', 'SE', 'SI', 'SK']);
export function regimesFor(country) {
  return EU.has(country) ? [checkSwiss, checkEU] : [checkSwiss];
}

export function checkAll(message, country) {
  return regimesFor(country).map((check) => check(message));
}

// An institution's keys: hybrid encryption keys and an Ed25519 signing key (RFC 8032), as PEM.
export function generateInstitutionKeys() {
  const enc = generateRecipientKeys();
  const sig = generateKeyPairSync('ed25519');
  return {
    publicKeys: { ...enc.publicKeys, ed25519: sig.publicKey.export({ type: 'spki', format: 'pem' }) },
    privateKeys: { ...enc.privateKeys, ed25519: sig.privateKey.export({ type: 'pkcs8', format: 'pem' }) },
  };
}

// Originator. Returns { blocked } when Swiss law forbids sending, or the envelope to transmit and a
// copy sealed to the originator itself. `checks` covers the beneficiary's rules too, as a warning.
export function prepare({ transferId, message, from, to, originatorKeys, beneficiaryKeys }) {
  if (!ID.test(transferId ?? '')) throw new TypeError('transferId must look like tr-<16 hex>');
  const checks = checkAll(message, to.country);
  const swiss = checks[0];
  if (!swiss.complete) return { blocked: `Incomplete under Swiss law, not sent: ${swiss.missing.join('; ')}`, checks };
  const { commitment, salt } = commitMessage(message);
  const payload = Buffer.from(canonicalize({ message, salt: salt.toString('hex') }), 'utf8');
  try {
    return {
      checks,
      commitment,
      envelope: { v: 1, transferId, from: from.id, to: to.id, commitment, sealed: seal(beneficiaryKeys, payload, aad(transferId, to.id)) },
      ownCopy: seal(originatorKeys, payload, aad(transferId, from.id)),
    };
  } finally {
    payload.fill(0);
  }
}

function openPayload(privateKeys, sealed, transferId, who) {
  const payload = open(privateKeys, sealed, aad(transferId, who));
  try {
    return JSON.parse(payload.toString('utf8'));
  } finally {
    payload.fill(0);
  }
}

// Beneficiary. Opens the message, checks it is the committed one, checks completeness under its
// own rules, and signs the receipt. The message is returned for display, never stored in clear.
export function receive({ envelope, institution, privateKeys, now = new Date() }) {
  if (envelope.to !== institution.id) throw new Error('This message is addressed to another institution');
  const { message, salt } = openPayload(privateKeys, envelope.sealed, envelope.transferId, institution.id);
  if (commitMessage(message, Buffer.from(salt, 'hex')).commitment !== envelope.commitment) throw new Error('The message does not match its commitment: rejected');
  const checks = checkAll(message, institution.country);
  const accepted = checks.every((c) => c.complete);
  const receipt = {
    v: 1,
    transferId: envelope.transferId,
    commitment: envelope.commitment,
    from: envelope.from,
    to: institution.id,
    decision: accepted ? 'accepted' : 'rejected',
    checks: checks.map((c) => ({ regime: c.regime, complete: c.complete, missing: c.missing })),
    receivedAt: now.toISOString(),
  };
  const signature = sign(null, Buffer.from(canonicalize(receipt), 'utf8'), createPrivateKey(privateKeys.ed25519)).toString('base64');
  return { message, receipt: { ...receipt, alg: 'Ed25519', signature } };
}

// The originator reads its own copy, for its records (Art. 7 AMLA).
export function readOwnCopy({ ownCopy, transferId, institution, privateKeys }) {
  return openPayload(privateKeys, ownCopy, transferId, institution.id).message;
}

export function verifyReceipt(signed, beneficiaryPublicKeys) {
  const { alg, signature, ...receipt } = signed ?? {};
  if (alg !== 'Ed25519' || typeof signature !== 'string') return false;
  return verify(null, Buffer.from(canonicalize(receipt), 'utf8'), createPublicKey(beneficiaryPublicKeys.ed25519), Buffer.from(signature, 'base64'));
}

// Auditor: one transfer, without plaintext. `anchored` is the commitment stored on-chain for the
// transaction hash; `txSucceeded` whether that transaction exists and succeeded.
export function audit({ receipt, beneficiaryPublicKeys, anchored, txSucceeded }) {
  const findings = [];
  if (!verifyReceipt(receipt, beneficiaryPublicKeys)) findings.push('receipt signature invalid');
  if (receipt?.decision !== 'accepted') findings.push('the beneficiary did not accept the message');
  if (!anchored) findings.push('no commitment anchored for this transaction');
  else if (anchored.toLowerCase().replace(/^0x/, '') !== receipt?.commitment) findings.push('anchored commitment differs from the receipt');
  if (!txSucceeded) findings.push('transaction not found or failed');
  return { ok: findings.length === 0, findings };
}
