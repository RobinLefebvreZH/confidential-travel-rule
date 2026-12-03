// Local state of the pilot, outside the repository, owner-only permissions (folders 0700,
// files 0600). In reality each institution keeps its own keys and records on its own premises.
//
//   keys/<institution>.json     encryption and signing keys of the synthetic institutions
//   transfers/<transferId>.json sealed message, sealed own copy, commitment, receipt, transaction
// No travel rule message is ever stored in clear.

import { mkdirSync, readFileSync, writeFileSync, existsSync, chmodSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';

export function defaultStateDir(env = process.env) {
  return env.STATE_DIR || join(homedir(), '.local', 'share', 'confidential-travel-rule');
}

const SAFE = /^[A-Za-z0-9_-]{1,64}$/;

export class Store {
  #dir;

  constructor(dir) {
    this.#dir = dir;
    for (const d of ['', 'keys', 'transfers']) {
      mkdirSync(join(dir, d), { recursive: true, mode: 0o700 });
      chmodSync(join(dir, d), 0o700);
    }
  }

  #path(folder, id) {
    if (!SAFE.test(id)) throw new Error('Invalid identifier');
    return join(this.#dir, folder, `${id}.json`);
  }

  #write(file, value) {
    writeFileSync(file, JSON.stringify(value, null, 2), { mode: 0o600 });
    chmodSync(file, 0o600);
  }

  keys(id, generate) {
    const file = this.#path('keys', id);
    if (!existsSync(file)) this.#write(file, generate());
    return JSON.parse(readFileSync(file, 'utf8'));
  }

  saveTransfer(t) { this.#write(this.#path('transfers', t.transferId), t); }
  transfer(id) {
    const file = this.#path('transfers', id);
    return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : null;
  }
  transfers() {
    return readdirSync(join(this.#dir, 'transfers')).filter((f) => f.endsWith('.json'))
      .map((f) => JSON.parse(readFileSync(join(this.#dir, 'transfers', f), 'utf8')))
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  }
}
