// Starts the local interface:  npm run ui
//
// Without Sepolia settings in .env, the exchange runs locally: messages, checks and receipts, but
// no transfer. With SEPOLIA_RPC_URL, the three keystore names and TravelRuleAnchor deployed
// (README), it asks once for each keystore password, without echoing it (Enter reuses the
// previous one), sends real Sepolia test transfers and anchors each message's commitment.
// Serves the interface on http://127.0.0.1:<UI_PORT>.

import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Cast } from './cast.js';
import { Store, defaultStateDir } from './store.js';
import { TravelRuleService } from './service.js';
import { createApp } from './server.js';
import { loadDeployment } from './deployment.js';

const [major, minor] = process.versions.node.split('.').map(Number);
if (major < 24 || (major === 24 && minor < 7)) {
  console.error(`Node.js 24.7 or later is required for ML-KEM (you have ${process.version}). With nvm: nvm install 24`);
  process.exit(1);
}

function askHidden(question) {
  return new Promise((resolve, reject) => {
    const { stdin, stdout } = process;
    if (!stdin.isTTY) return reject(new Error('Run this in a terminal: passwords are typed, never passed as arguments.'));
    stdin.setRawMode(true);
    stdout.write(question);
    stdin.resume();
    let value = '';
    const onData = (buf) => {
      for (const ch of buf.toString('utf8')) {
        if (ch === '\r' || ch === '\n') {
          stdin.setRawMode(false); stdin.pause(); stdin.off('data', onData); stdout.write('\n');
          return resolve(value);
        }
        if (ch === '\u0003') { stdout.write('\n'); process.exit(130); }
        if (ch === '\u007f') value = value.slice(0, -1);
        else value += ch;
      }
    };
    stdin.on('data', onData);
  });
}

let chain = null;
const env = process.env;
const d = loadDeployment();
const accounts = [env.ANCHOR_ACCOUNT, env.ORIGINATOR_ACCOUNT, env.BENEFICIARY_ACCOUNT];
if (env.SEPOLIA_RPC_URL && accounts.every(Boolean) && d?.contracts?.travelRuleAnchor) {
  const secretDir = mkdtempSync(join(tmpdir(), 'ctr-'));
  process.on('exit', () => rmSync(secretDir, { recursive: true, force: true }));
  for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(sig, () => process.exit(0));
  const passwordFiles = {};
  let previous = '';
  for (const account of [...new Set(accounts)]) {
    const typed = await askHidden(`Keystore password for ${account}${previous ? ' (Enter = same as previous)' : ''}: `);
    previous = typed || previous;
    passwordFiles[account] = join(secretDir, account.replace(/[^A-Za-z0-9_-]/g, '_'));
    writeFileSync(passwordFiles[account], previous, { mode: 0o600 });
  }
  const cast = new Cast({ rpcUrl: env.SEPOLIA_RPC_URL, passwordFiles });
  const addressOf = async (account) => cast.address(account).catch(() => { throw new Error(`Wrong password for ${account}, or no such keystore (cast wallet list).`); });
  const [anchorOwner, originatorWallet, beneficiaryWallet] = [await addressOf(env.ANCHOR_ACCOUNT), await addressOf(env.ORIGINATOR_ACCOUNT), await addressOf(env.BENEFICIARY_ACCOUNT)];
  const owner = (await cast.call(d.contracts.travelRuleAnchor, 'OWNER()(address)')).trim();
  if (owner.toLowerCase() !== anchorOwner.toLowerCase()) throw new Error(`${env.ANCHOR_ACCOUNT} (${anchorOwner}) is not the owner of TravelRuleAnchor ${d.contracts.travelRuleAnchor}.`);
  chain = { cast, anchorAccount: env.ANCHOR_ACCOUNT, originatorAccount: env.ORIGINATOR_ACCOUNT, originatorWallet, beneficiaryWallet, anchor: d.contracts.travelRuleAnchor };
} else {
  console.log('Sepolia is off (see README): messages, checks and receipts run locally, without transfers.');
}

const stateDir = defaultStateDir();
const store = new Store(stateDir);
if (process.platform === 'darwin') { try { execFileSync('tmutil', ['addexclusion', stateDir], { stdio: 'ignore' }); } catch { /* not fatal */ } }

const service = new TravelRuleService({ store, chain });
const app = createApp({ service });
const port = await app.listen(Number(env.UI_PORT || 8792));
console.log(`\nConfidential Travel Rule pilot running on http://127.0.0.1:${port}`);
console.log(chain ? `Sepolia transfers from ${chain.originatorWallet} to ${chain.beneficiaryWallet}, anchored in ${chain.anchor}` : 'No transfers.');
console.log('Synthetic data only. Press Ctrl+C to stop.\n');
