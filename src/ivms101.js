// Small read helpers over an IVMS101 payload (interVASP Messaging Standard, data model only).
// Field names follow the IVMS101 data model; check them against the official specification
// before production use: https://www.intervasp.org/

const first = (arr) => (Array.isArray(arr) && arr.length > 0 ? arr[0] : undefined);

export function naturalPerson(party, list) {
  return first(party?.[list])?.naturalPerson;
}

export function hasName(person) {
  const id = first(person?.name?.nameIdentifier);
  return Boolean(id?.primaryIdentifier);
}

export function hasAddress(person, { requireCountry = false } = {}) {
  const a = first(person?.geographicAddress);
  if (!a) return false;
  const hasLine = Boolean(a.streetName || first(a.addressLine));
  const hasTown = Boolean(a.townName);
  return hasLine && hasTown && (!requireCountry || Boolean(a.country));
}

export function hasDateAndPlaceOfBirth(person) {
  const d = person?.dateAndPlaceOfBirth;
  return Boolean(d?.dateOfBirth && d?.placeOfBirth);
}

export function hasNationalId(person) {
  return Boolean(person?.nationalIdentification?.nationalIdentifier);
}

export function hasCustomerId(person) {
  return Boolean(person?.customerIdentification);
}

export function hasAccount(party) {
  return Array.isArray(party?.accountNumber) && party.accountNumber.some(Boolean);
}
