# Architecture

## Flow

1. The originator institution builds the IVMS101 message and checks it (`checkSwiss`, and `checkEU` for EU counterparties). An incomplete message under Swiss law is not sent.
2. It computes a salted commitment and encrypts message and salt end to end for the beneficiary institution (X25519 and ML-KEM-768), and a copy for itself (Art. 7 GwG).
3. The beneficiary decrypts, recomputes the commitment, checks completeness under its own rules, screens (outside this pilot) and signs a receipt: accepted or rejected, with the names of missing fields.
4. Only after an accepted receipt, the originator broadcasts the transfer and anchors the commitment with the transaction hash (`TravelRuleAnchor`).
5. An auditor checks, for each transfer, the receipt's signature and decision, the anchored commitment and the transaction, without plaintext.
6. Later: a zero-knowledge proof of completeness replaces trust in the receipt (`circuits/README.md`).

## Who may see what

| Data | Beneficiary institution | Hub or relay | Auditor or supervisor |
|---|---|---|---|
| Originator and beneficiary data | Yes | No | On request |
| Amount and asset | Yes | No | On request |
| Signed receipt (no personal data) | Signs it | No | Yes |
| Commitment and transaction hash | Yes | Public | Yes |

## Swiss and EU differences that matter in code

The Swiss rule accepts a customer number or a national identity number instead of the address. The EU rule asks for the address with country together with an official document number and a customer number, or alternatively the date and place of birth. The tests show both cases.

Full legal texts: [LEGAL_BASIS.md](LEGAL_BASIS.md). Open points: [OPEN_QUESTIONS.md](OPEN_QUESTIONS.md).
