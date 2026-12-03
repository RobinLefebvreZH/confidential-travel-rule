# Sources

Only primary or highly reputable sources are used: official legal portals, regulators, standard bodies, the maintainers of audited open-source code, and recognised law or audit firms. Legal texts are listed separately, in full, in [LEGAL_BASIS.md](LEGAL_BASIS.md).

| Source | Role in this project | Link |
|---|---|---|
| FINMA Guidance 02/2019, Payments on the blockchain | Swiss application of Art. 10 GwV-FINMA to blockchain transfers | [https://www.finma.ch/en/news/2019/08/20190826-mm-kryptogwg/](https://www.finma.ch/en/news/2019/08/20190826-mm-kryptogwg/) |
| IVMS101 (interVASP Messaging Standard) | Data model for originator and beneficiary information | [https://intervasp.org/](https://intervasp.org/) |
| Travel Rule Protocol (OpenVASP Association) | Open, decentralised transport protocol | [https://gitlab.com/OpenVASP/travel-rule-protocol](https://gitlab.com/OpenVASP/travel-rule-protocol) |
| 21 Analytics, TRP documentation | Swiss implementation notes | [https://docs.21analytics.ch/6.0.0/trp.html](https://docs.21analytics.ch/6.0.0/trp.html) |
| Circom | Circuit language planned for the completeness proof. GPL-3.0 compiler | [https://github.com/iden3/circom](https://github.com/iden3/circom) |
| Semaphore | Reference for audited Circom circuits | [https://github.com/semaphore-protocol/semaphore](https://github.com/semaphore-protocol/semaphore) |
| Node.js crypto module | AES-256-GCM, X25519, ML-KEM-768 (`encapsulate`, from Node.js 24.7), HKDF, SHA-256, Ed25519 and secure randomness, backed by OpenSSL | [https://nodejs.org/api/crypto.html](https://nodejs.org/api/crypto.html) |
| NIST FIPS 203 (13 August 2024) | ML-KEM, the post-quantum KEM used for the messages | [https://csrc.nist.gov/pubs/fips/203/final](https://csrc.nist.gov/pubs/fips/203/final) |
| NIST SP 800-227 (September 2025) | Recommendations for KEMs; section 4.6 on composite KEMs and key combiners | [https://csrc.nist.gov/pubs/sp/800/227/final](https://csrc.nist.gov/pubs/sp/800/227/final) |
| RFC 9180 (HPKE) | DHKEM(X25519, HKDF-SHA256) | [https://www.rfc-editor.org/rfc/rfc9180](https://www.rfc-editor.org/rfc/rfc9180) |
| RFC 8032 | Ed25519 signatures on receipts | [https://www.rfc-editor.org/rfc/rfc8032](https://www.rfc-editor.org/rfc/rfc8032) |
| forge-std v1.17.0 and Foundry | Contract tests, deployment script and `cast`, which signs with encrypted keystores. MIT or Apache-2.0 | [https://github.com/foundry-rs/forge-std](https://github.com/foundry-rs/forge-std) |
| Fedlex | Official publication platform of Swiss federal law; source of every Swiss legal text | [https://www.fedlex.admin.ch/](https://www.fedlex.admin.ch/) |
| EUR-Lex | Official portal of EU law; source of every EU legal text | [https://eur-lex.europa.eu/](https://eur-lex.europa.eu/) |
| Apache License 2.0 | Licence of this repository | [https://www.apache.org/licenses/LICENSE-2.0](https://www.apache.org/licenses/LICENSE-2.0) |
| Developer Certificate of Origin | Sign-off rule for contributions | [https://developercertificate.org/](https://developercertificate.org/) |
| Gitleaks | Secret scanning in CI (MIT licence) | [https://github.com/gitleaks/gitleaks](https://github.com/gitleaks/gitleaks) |
| EDPB Guidelines 02/2025 on blockchain, v2.0 (7 July 2026) | Benchmark for keeping personal data off-chain | [https://www.edpb.europa.eu/system/files/2026-07/edpb_guidelines_202502_blockchain_v2_en.pdf](https://www.edpb.europa.eu/system/files/2026-07/edpb_guidelines_202502_blockchain_v2_en.pdf) |

## Licence compatibility

Own code is Apache-2.0. There is no npm dependency; forge-std (MIT or Apache-2.0) is used for contract tests and deployment only. Circom's compiler is GPL-3.0 and would be used as a tool only, when the circuit is written.

All links were checked on 3 December 2026.
