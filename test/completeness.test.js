import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkSwiss, checkEU, commitMessage, anchorRecord } from '../src/index.js';

// Synthetic IVMS101-shaped message. No real person.
const person = (extra = {}) => ({
  naturalPerson: {
    name: { nameIdentifier: [{ primaryIdentifier: 'Muster', secondaryIdentifier: 'Test', nameIdentifierType: 'LEGL' }] },
    ...extra,
  },
});
const msg = {
  originator: {
    originatorPersons: [person({
      geographicAddress: [{ addressType: 'HOME', streetName: 'Teststrasse', buildingNumber: '1', townName: 'Zürich', country: 'CH' }],
      nationalIdentification: { nationalIdentifier: 'X0000000', nationalIdentifierType: 'CCPT', countryOfIssue: 'CH' },
      customerIdentification: 'CUST-0001',
    })],
    accountNumber: ['0x1111111111111111111111111111111111111111'],
  },
  beneficiary: {
    beneficiaryPersons: [person()],
    accountNumber: ['0x2222222222222222222222222222222222222222'],
  },
};

test('a complete message passes both regimes', () => {
  assert.equal(checkSwiss(msg).complete, true);
  assert.equal(checkEU(msg).complete, true);
});

test('Swiss rule accepts a customer number instead of the address; EU rule does not', () => {
  const o = structuredClone(msg);
  delete o.originator.originatorPersons[0].naturalPerson.geographicAddress;
  assert.equal(checkSwiss(o).complete, true);
  assert.equal(checkEU(o).complete, false);
});

test('a missing beneficiary name is reported', () => {
  const o = structuredClone(msg);
  o.beneficiary.beneficiaryPersons[0].naturalPerson.name.nameIdentifier = [];
  assert.deepEqual(checkSwiss(o).missing, ['beneficiary.name']);
});

test('commitments differ with the salt and bind the transaction hash', () => {
  const a = commitMessage(msg);
  const b = commitMessage(msg);
  assert.notEqual(a.commitment, b.commitment);
  const anchor = anchorRecord({ commitment: a.commitment, txHash: '0x' + 'ab'.repeat(32), chainId: 1 });
  assert.equal(anchor.txHash.length, 66);
});
