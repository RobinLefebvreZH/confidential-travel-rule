import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const ADDRESS = /^0x[0-9a-fA-F]{40}$/;

// Addresses of the deployment. The first start after `forge script` reads them from Foundry's
// broadcast record and keeps them in deployments/sepolia.json, the public record of the pilot.
export function loadDeployment(root = ROOT) {
  const file = join(root, 'deployments', 'sepolia.json');
  if (existsSync(file)) return JSON.parse(readFileSync(file, 'utf8'));
  const run = join(root, 'broadcast', 'Deploy.s.sol', '11155111', 'run-latest.json');
  if (!existsSync(run)) return null;
  // Only contracts whose creation was mined successfully: a broadcast that stopped half-way
  // lists addresses that hold no code.
  const record = JSON.parse(readFileSync(run, 'utf8'));
  const mined = new Set((record.receipts ?? []).filter((r) => r.status === '0x1' && r.contractAddress).map((r) => r.contractAddress.toLowerCase()));
  const created = Object.fromEntries(record.transactions
    .filter((t) => t.transactionType === 'CREATE' && mined.has(String(t.contractAddress).toLowerCase()))
    .map((t) => [t.contractName, t.contractAddress]));
  const d = { network: 'sepolia', chainId: 11155111, contracts: { travelRuleAnchor: created.TravelRuleAnchor } };
  for (const [k, v] of Object.entries(d.contracts)) if (!ADDRESS.test(v ?? '')) throw new Error(`Address of ${k} missing: not mined according to the broadcast record`);
  mkdirSync(join(root, 'deployments'), { recursive: true });
  writeFileSync(file, `${JSON.stringify(d, null, 2)}\n`);
  return d;
}
