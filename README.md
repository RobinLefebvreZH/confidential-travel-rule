# Confidential Travel Rule

End-to-end encrypted travel rule messages with verifiable completeness (Art. 10 AMLO-FINMA, EU TFR).

> **Status:** research prototype. Not audited. Synthetic data and test networks only. Nothing in this repository is legal, tax or investment advice.

## Why this exists

Since 2019, FINMA requires that originator and beneficiary information travel with every crypto-asset transfer between supervised institutions, without any threshold. The data must reach the beneficiary's institution, but nobody else. This project prepares an end-to-end encrypted travel rule message, checks its completeness against Swiss and EU rules, and commits to it so that an auditor can later verify, without reading it, that every transfer carried a complete message.

The design follows the working paper *A Confidential Travel Rule* by Robin Gregory Lefebvre (November 2026), included in [docs/paper/](docs/paper/) as PDF and Word files.

## Goal

A working proof of concept on Ethereum Sepolia, then a limited mainnet proof of concept once the audit and legal gates are passed. See [docs/PILOT.md](docs/PILOT.md).

## What is in this repository

- `src/completeness.js`: completeness checks for Art. 10 AMLO-FINMA and Art. 14 of Regulation (EU) 2023/1113 on IVMS101-shaped messages.
- `src/commitment.js`: salted commitment and the anchor record linking it to the transaction hash.
- `circuits/README.md`: specification of the future zero-knowledge completeness circuit.

## What is deliberately not here (yet)

- The transport layer. TRP (OpenVASP Association) stays the protocol; this project adds encryption, commitments and proofs on top.
- Sanctions screening, which needs fuzzy matching and human review and stays with the beneficiary institution on decrypted data.
- The circuit itself, to be written in Circom and audited.

## Layout

```
src/                  completeness checks and commitments (own code, Apache-2.0)
circuits/             specification of the zero-knowledge circuit (not implemented)
test/                 tests with synthetic messages
docs/                 architecture, legal basis, sources, open questions
```

## Quick start

Requires Node.js 22 or later. No dependency to install.

```bash
git clone https://github.com/RobinLefebvreZH/10-confidential-travel-rule.git
cd 10-confidential-travel-rule
npm test
```

## Configuration

Copy `.env.example` to `.env` if you need local settings. `.env` is ignored by git and must never contain a private key or any other secret value. See [SECURITY.md](SECURITY.md).

## Legal basis

Every provision below is reproduced **in full, in French and German**, with links to the official source, in [docs/LEGAL_BASIS.md](docs/LEGAL_BASIS.md).

| Provision | Why it matters here |
|---|---|
| Art. 10 GwV-FINMA | Name, account number and address (or alternatives) of the originator, name and account number of the beneficiary. |
| Art. 14 Regulation (EU) 2023/1113 | EU travel rule for crypto-asset transfers; stricter alternatives for the originator's address route. Data must be sent securely and in line with the GDPR (para. 4). |
| Art. 7 GwG | The beneficiary keeps the data it receives for ten years; encryption changes where data sits, not that duty. |
| Art. 6 and 8 FADP | Proportionality and security: no copies at hubs or relays. |
| Art. 16 FADP | Cross-border disclosure when the beneficiary institution is abroad. |

## Documentation

- [Paper](docs/paper/): the working paper behind this project
- [Pilot plan](docs/PILOT.md): Sepolia, then mainnet, with gates
- [Architecture](docs/ARCHITECTURE.md): components, flows, trade-offs
- [Legal basis](docs/LEGAL_BASIS.md): full legal texts (FR/DE) with sources
- [Sources](docs/SOURCES.md): every reused component and reference, with links, versions and licences
- [Open questions](docs/OPEN_QUESTIONS.md): legal uncertainties and technical bottlenecks

## Licence and attribution

Code and documentation are licensed under the [Apache License 2.0](LICENSE). The working paper in `docs/paper/` is licensed under [CC BY-ND 4.0](docs/paper/LICENSE.md): it may be shared with attribution, but not altered. Keep the [NOTICE](NOTICE) file and credit the author in any copy or derivative work. [TERMS.md](TERMS.md) sets out the attribution rules, Swiss law and the jurisdiction of the courts of Zurich. Contact: robin.lefebvre.zh@gmail.com. Third-party components keep their own licences ([docs/SOURCES.md](docs/SOURCES.md)).

## Author

Robin Gregory Lefebvre, Zurich. [github.com/RobinLefebvreZH](https://github.com/RobinLefebvreZH)
