// Completeness checks of a travel rule message, before it is encrypted for the beneficiary VASP.
// These are the statements that the zero-knowledge circuit will later prove without revealing
// the data (docs/ARCHITECTURE.md). Full legal texts: docs/LEGAL_BASIS.md.

import { naturalPerson, hasName, hasAddress, hasDateAndPlaceOfBirth, hasNationalId, hasCustomerId, hasAccount } from './ivms101.js';

// Art. 10 para. 1 AMLO-FINMA (GwV-FINMA). No threshold applies to blockchain transfers in
// Swiss practice (FINMA Guidance 02/2019). `transactionReference` replaces a missing account number.
export function checkSwiss(msg) {
  const missing = [];
  const o = naturalPerson(msg?.originator, 'originatorPersons');
  const b = naturalPerson(msg?.beneficiary, 'beneficiaryPersons');
  const ref = Boolean(msg?.transactionReference);
  if (!hasName(o)) missing.push('originator.name');
  if (!hasAccount(msg?.originator) && !ref) missing.push('originator.accountNumber or transactionReference');
  if (!(hasAddress(o) || hasDateAndPlaceOfBirth(o) || hasCustomerId(o) || hasNationalId(o))) {
    missing.push('originator.address (or date and place of birth, customer number or national identity number)');
  }
  if (!hasName(b)) missing.push('beneficiary.name');
  if (!hasAccount(msg?.beneficiary) && !ref) missing.push('beneficiary.accountNumber or transactionReference');
  return { regime: 'CH Art. 10 GwV-FINMA', complete: missing.length === 0, missing };
}

// Art. 14 paras. 1 and 2 of Regulation (EU) 2023/1113, for transfers recorded on a DLT network.
// The distributed ledger address is carried in accountNumber here.
export function checkEU(msg) {
  const missing = [];
  const o = naturalPerson(msg?.originator, 'originatorPersons');
  const b = naturalPerson(msg?.beneficiary, 'beneficiaryPersons');
  if (!hasName(o)) missing.push('originator.name');
  if (!hasAccount(msg?.originator)) missing.push('originator distributed ledger address');
  const addressRoute = hasAddress(o, { requireCountry: true }) && hasNationalId(o) && hasCustomerId(o);
  if (!(addressRoute || hasDateAndPlaceOfBirth(o))) {
    missing.push('originator address with country, official identity document number and customer number, or date and place of birth');
  }
  if (!hasName(b)) missing.push('beneficiary.name');
  if (!hasAccount(msg?.beneficiary)) missing.push('beneficiary distributed ledger address');
  return { regime: 'EU Art. 14 Regulation (EU) 2023/1113', complete: missing.length === 0, missing };
}
