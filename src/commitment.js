// Commitment anchored on-chain (or in an append-only log) together with the transaction hash.
// The message itself travels only end-to-end encrypted to the beneficiary VASP.

import { createHash, randomBytes } from 'node:crypto';
import { canonicalize } from './canonical.js';

const DOMAIN = Buffer.from('confidential-travel-rule/commitment/v1\0', 'utf8');

export function commitMessage(message, salt = randomBytes(32)) {
  const commitment = createHash('sha256').update(DOMAIN).update(salt).update(canonicalize(message), 'utf8').digest('hex');
  return { commitment, salt };
}

export function anchorRecord({ commitment, txHash, chainId }) {
  if (!/^0x[0-9a-fA-F]{64}$/.test(txHash)) throw new TypeError('txHash must be a 32-byte hex string');
  return { v: 1, commitment, txHash: txHash.toLowerCase(), chainId };
}
