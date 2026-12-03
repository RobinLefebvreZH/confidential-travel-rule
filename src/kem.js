// Hybrid public-key encryption of a travel rule message to one recipient (same code as project 09).
//
// Two key encapsulations are run side by side, both built into Node.js 24.7 or later (OpenSSL):
//   - X25519, as DHKEM(X25519, HKDF-SHA256) of RFC 9180;
//   - ML-KEM-768, the post-quantum KEM of NIST FIPS 203.
// The two shared secrets are combined with HKDF-SHA256 (RFC 5869), bound to both ciphertexts and
// both public keys, like the combiner of NIST SP 800-227, section 4.6. The secret stays protected
// as long as either X25519 or ML-KEM holds. AES-256-GCM encrypts the payload, with associated
// data that binds it to one transfer.
// No cryptographic primitive is implemented here: this file only assembles Node.js built-ins.

import {
  generateKeyPairSync, createPublicKey, createPrivateKey, encapsulate, decapsulate,
  hkdfSync, createHash, randomBytes, createCipheriv, createDecipheriv,
} from 'node:crypto';

export const ALG = 'X25519+ML-KEM-768/HKDF-SHA256/AES-256-GCM';
const LABEL = Buffer.from('10-confidential-travel-rule hybrid v1', 'utf8');

const b64 = (buf) => Buffer.from(buf).toString('base64');
const unb64 = (s) => Buffer.from(String(s), 'base64');
const spkiDigest = (key) => createHash('sha256').update(key.export({ type: 'spki', format: 'der' })).digest();

export function generateRecipientKeys() {
  const x = generateKeyPairSync('x25519');
  const m = generateKeyPairSync('ml-kem-768');
  return {
    publicKeys: { x25519: x.publicKey.export({ type: 'spki', format: 'pem' }), mlkem768: m.publicKey.export({ type: 'spki', format: 'pem' }) },
    privateKeys: { x25519: x.privateKey.export({ type: 'pkcs8', format: 'pem' }), mlkem768: m.privateKey.export({ type: 'pkcs8', format: 'pem' }) },
  };
}

function publicPair(publicKeys) {
  const x = createPublicKey(publicKeys.x25519);
  const m = createPublicKey(publicKeys.mlkem768);
  if (x.asymmetricKeyType !== 'x25519' || m.asymmetricKeyType !== 'ml-kem-768') throw new TypeError('Expected an X25519 and an ML-KEM-768 public key');
  return { x, m };
}

function combine(sharedX, sharedM, ctX, ctM, pubX, pubM) {
  // HKDF's info is limited to 1024 bytes in Node.js: the transcript goes in as its SHA-256.
  const transcript = createHash('sha256').update(ctX).update(ctM).update(spkiDigest(pubX)).update(spkiDigest(pubM)).digest();
  const info = Buffer.concat([LABEL, transcript]);
  return Buffer.from(hkdfSync('sha256', Buffer.concat([sharedM, sharedX]), Buffer.alloc(0), info, 32));
}

// Encrypts `plaintext` (Buffer or Uint8Array) for the holder of `publicKeys`. `aad` (string) is
// authenticated but not encrypted: the same string is required to decrypt.
export function seal(publicKeys, plaintext, aad) {
  const { x, m } = publicPair(publicKeys);
  const ex = encapsulate(x);
  const em = encapsulate(m);
  const key = combine(ex.sharedKey, em.sharedKey, ex.ciphertext, em.ciphertext, x, m);
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  cipher.setAAD(Buffer.from(aad, 'utf8'));
  const ct = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  key.fill(0);
  return { alg: ALG, ctX: b64(ex.ciphertext), ctM: b64(em.ciphertext), iv: b64(iv), ct: b64(ct), tag: b64(cipher.getAuthTag()) };
}

// Decrypts what `seal` produced. Throws if the key, the data or the associated data is wrong.
export function open(privateKeys, sealed, aad) {
  if (sealed?.alg !== ALG) throw new TypeError(`Unsupported algorithm: ${sealed?.alg}`);
  const xPriv = createPrivateKey(privateKeys.x25519);
  const mPriv = createPrivateKey(privateKeys.mlkem768);
  const ctX = unb64(sealed.ctX);
  const ctM = unb64(sealed.ctM);
  const key = combine(decapsulate(xPriv, ctX), decapsulate(mPriv, ctM), ctX, ctM, createPublicKey(xPriv), createPublicKey(mPriv));
  try {
    const decipher = createDecipheriv('aes-256-gcm', key, unb64(sealed.iv));
    decipher.setAAD(Buffer.from(aad, 'utf8'));
    decipher.setAuthTag(unb64(sealed.tag));
    return Buffer.concat([decipher.update(unb64(sealed.ct)), decipher.final()]);
  } finally {
    key.fill(0);
  }
}
