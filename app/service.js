// The pilot's workflow, independent of the web layer.
//
// Originator institution (Swiss): builds the IVMS101 message from the form, checks it, refuses an
// incomplete one, seals it to the beneficiary institution and keeps a sealed copy.
// Beneficiary institution (Swiss or German): opens it, checks it under its rules, signs a receipt.
// Originator: only after an accepted receipt, sends the Sepolia test transfer, then anchors the
// message's commitment with the transaction hash.
// Auditor: checks every executed transfer without reading any message.

import { randomBytes } from 'node:crypto';
import { checkAll, generateInstitutionKeys, prepare, receive, audit } from '../src/exchange.js';

export const ORIGINATOR = Object.freeze({ id: 'vasp-ch-a', name: 'Originator VASP AG (synthetic)', country: 'CH' });
export const RECEIVERS = Object.freeze([
  { id: 'vasp-ch-b', name: 'Beneficiary VASP AG (synthetic)', country: 'CH' },
  { id: 'casp-de', name: 'Beneficiary CASP GmbH (synthetic, Germany)', country: 'DE' },
]);

const TEXT = /^[\p{L}\p{N} .,'()/-]{0,70}$/u;
const DATE = /^(\d{4}-\d{2}-\d{2})?$/;
const COUNTRY = /^([A-Z]{2})?$/;
const MAX_WEI = 10n ** 15n; // 0.001 ETH
const PLACEHOLDER_FROM = '0x1111111111111111111111111111111111111111';
const PLACEHOLDER_TO = '0x2222222222222222222222222222222222222222';

// "0.0001" ETH to wei, without floats.
export function weiOf(value) {
  const m = /^0\.([0-9]{1,18})$|^([0-9]{1,3})(?:\.([0-9]{1,18}))?$/.exec(String(value ?? '').trim());
  if (!m) throw new Error('Amount: ETH with a dot, for example 0.0001');
  const whole = BigInt(m[2] ?? '0');
  const frac = (m[1] ?? m[3] ?? '').padEnd(18, '0');
  const wei = whole * 10n ** 18n + BigInt(frac);
  if (wei === 0n) throw new Error('Amount: more than zero');
  if (wei > MAX_WEI) throw new Error('Amount: at most 0.001 Sepolia ETH in the pilot');
  return wei;
}

function field(form, name, pattern = TEXT) {
  const v = String(form?.[name] ?? '').trim();
  if (!pattern.test(v)) throw new Error(`${name}: letters, digits and simple punctuation, at most 70 characters`);
  return v;
}

const name = (first, last) => (last ? { name: { nameIdentifier: [{ primaryIdentifier: last, secondaryIdentifier: first || undefined, nameIdentifierType: 'LEGL' }] } } : {});

export class TravelRuleService {
  #store; #chain; #now;

  // chain: null, or { cast, originatorAccount, anchorAccount, originatorWallet, beneficiaryWallet, anchor }
  constructor({ store, chain = null, now = () => new Date() }) {
    this.#store = store;
    this.#chain = chain;
    this.#now = now;
  }

  #keys(id) {
    return this.#store.keys(id, generateInstitutionKeys);
  }

  #receiver(id) {
    const r = RECEIVERS.find((x) => x.id === id);
    if (!r) throw new Error('Unknown beneficiary institution');
    return r;
  }

  // IVMS101 message from the form. Empty fields are left out, so the checks see what is missing.
  buildMessage(form) {
    const o = {
      first: field(form, 'originatorFirstName'), last: field(form, 'originatorLastName'),
      street: field(form, 'street'), building: field(form, 'buildingNumber'), town: field(form, 'town'), country: field(form, 'country', COUNTRY),
      birthDate: field(form, 'dateOfBirth', DATE), birthPlace: field(form, 'placeOfBirth'),
      nationalId: field(form, 'nationalId'), customerId: field(form, 'customerId'),
    };
    const person = {
      ...name(o.first, o.last),
      ...(o.street || o.town ? { geographicAddress: [{ addressType: 'HOME', streetName: o.street || undefined, buildingNumber: o.building || undefined, townName: o.town || undefined, country: o.country || undefined }] } : {}),
      ...(o.birthDate || o.birthPlace ? { dateAndPlaceOfBirth: { dateOfBirth: o.birthDate || undefined, placeOfBirth: o.birthPlace || undefined } } : {}),
      ...(o.nationalId ? { nationalIdentification: { nationalIdentifier: o.nationalId, nationalIdentifierType: 'CCPT', countryOfIssue: o.country || undefined } } : {}),
      ...(o.customerId ? { customerIdentification: o.customerId } : {}),
    };
    const wei = weiOf(form?.amount);
    return {
      wei,
      message: {
        originator: { originatorPersons: [{ naturalPerson: person }], accountNumber: [this.#chain?.originatorWallet ?? PLACEHOLDER_FROM] },
        beneficiary: { beneficiaryPersons: [{ naturalPerson: name(field(form, 'beneficiaryFirstName'), field(form, 'beneficiaryLastName')) }], accountNumber: [this.#chain?.beneficiaryWallet ?? PLACEHOLDER_TO] },
        transfer: { asset: 'ETH (Sepolia)', amount: String(form.amount).trim() },
      },
    };
  }

  check(form) {
    const to = this.#receiver(form?.to);
    return { checks: checkAll(this.buildMessage(form).message, to.country) };
  }

  send(form) {
    const to = this.#receiver(form?.to);
    const { message, wei } = this.buildMessage(form);
    const transferId = `tr-${randomBytes(8).toString('hex')}`;
    const p = prepare({ transferId, message, from: ORIGINATOR, to, originatorKeys: this.#keys(ORIGINATOR.id).publicKeys, beneficiaryKeys: this.#keys(to.id).publicKeys });
    if (p.blocked) return { blocked: p.blocked, checks: p.checks };
    this.#store.saveTransfer({
      transferId, createdAt: this.#now().toISOString(), to: to.id, wei: wei.toString(),
      commitment: p.commitment, envelope: p.envelope, ownCopy: p.ownCopy, receipt: null, txHash: null, anchorTx: null,
    });
    return { transferId, commitment: p.commitment, checks: p.checks };
  }

  // The beneficiary institution opens the message. It is returned once and never stored.
  receive(transferId) {
    const t = this.#store.transfer(transferId);
    if (!t) throw new Error('Unknown transfer');
    if (t.receipt) return { blocked: 'Already received and answered.' };
    const institution = this.#receiver(t.to);
    const r = receive({ envelope: t.envelope, institution, privateKeys: this.#keys(institution.id).privateKeys, now: this.#now() });
    t.receipt = r.receipt;
    this.#store.saveTransfer(t);
    return { message: r.message, receipt: r.receipt };
  }

  // Sends the test transfer once the beneficiary accepted, then anchors the commitment.
  // If anchoring fails, calling it again anchors without sending a second transfer.
  async execute(transferId) {
    const t = this.#store.transfer(transferId);
    if (!t) throw new Error('Unknown transfer');
    if (!this.#chain) return { blocked: 'Sepolia is off: set it up to send transfers (README).' };
    if (t.receipt?.decision !== 'accepted') return { blocked: 'The beneficiary institution has not accepted the message: no transfer.' };
    if (t.anchorTx) return { blocked: 'Already sent and anchored.' };
    const txs = [];
    if (!t.txHash) {
      t.txHash = await this.#chain.cast.transfer(this.#chain.originatorAccount, this.#chain.beneficiaryWallet, t.wei);
      this.#store.saveTransfer(t);
      txs.push(t.txHash);
    }
    t.anchorTx = await this.#chain.cast.send(this.#chain.anchorAccount, this.#chain.anchor, 'anchor(bytes32,bytes32)', [t.txHash, `0x${t.commitment}`]);
    this.#store.saveTransfer(t);
    txs.push(t.anchorTx);
    return { txs };
  }

  status() {
    const names = Object.fromEntries(RECEIVERS.map((r) => [r.id, r.name]));
    return {
      originator: ORIGINATOR,
      receivers: RECEIVERS,
      sepolia: this.#chain ? { anchor: this.#chain.anchor, from: this.#chain.originatorWallet, to: this.#chain.beneficiaryWallet } : null,
      transfers: this.#store.transfers().map((t) => ({
        transferId: t.transferId, createdAt: t.createdAt, to: names[t.to], commitment: t.commitment, wei: t.wei,
        decision: t.receipt?.decision ?? null, missing: t.receipt ? t.receipt.checks.flatMap((c) => c.missing) : [],
        txHash: t.txHash, anchorTx: t.anchorTx,
      })),
    };
  }

  // The auditor: receipts, signatures, anchored commitments, transactions. No message is opened.
  async audit() {
    const out = [];
    for (const t of this.#store.transfers()) {
      if (!t.txHash) { out.push({ transferId: t.transferId, ok: null, findings: ['not executed: no transfer to audit'] }); continue; }
      const anchored = this.#chain ? (await this.#chain.cast.call(this.#chain.anchor, 'commitmentOf(bytes32)(bytes32)', [t.txHash])).trim() : null;
      const zero = !anchored || /^0x0{64}$/.test(anchored);
      const txSucceeded = this.#chain ? await this.#chain.cast.txSucceeded(t.txHash) : false;
      out.push({ transferId: t.transferId, txHash: t.txHash, ...audit({ receipt: t.receipt, beneficiaryPublicKeys: this.#keys(t.to).publicKeys, anchored: zero ? null : anchored, txSucceeded }) });
    }
    return out;
  }
}
