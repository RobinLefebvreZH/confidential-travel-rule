# Architecture

## Flow

1. The originator institution builds the IVMS101 message and checks it (`checkSwiss`, and `checkEU` for EU counterparties).
2. It encrypts the message end to end for the beneficiary institution and computes a salted commitment.
3. It produces a zero-knowledge proof of completeness (future circuit) and sends message and proof over TRP.
4. The beneficiary verifies the proof, decrypts, screens and accepts.
5. The originator broadcasts the transfer and anchors the commitment with the transaction hash.
6. An auditor can check, for a sample of transfers, that a commitment and a valid proof exist, without plaintext.

## Who may see what

| Data | Beneficiary institution | Hub or relay | Auditor or supervisor |
|---|---|---|---|
| Originator and beneficiary data | Yes | No | On request |
| Amount and asset | Yes | No | On request |
| Proof of completeness | Useful | No | Yes |

## Swiss and EU differences that matter in code

The Swiss rule accepts a customer number or a national identity number instead of the address. The EU rule asks for the address with country together with an official document number and a customer number, or alternatively the date and place of birth. The tests show both cases.

Full legal texts: [LEGAL_BASIS.md](LEGAL_BASIS.md). Open points: [OPEN_QUESTIONS.md](OPEN_QUESTIONS.md).
