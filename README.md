# Confidential Travel Rule

End-to-end encrypted travel rule messages with verifiable completeness (Art. 10 AMLO-FINMA, EU TFR).

> **Status:** research prototype. Not audited. Synthetic data and test networks only. Nothing in this repository is legal, tax or investment advice.

## Why this exists

Since 2019, FINMA requires that originator and beneficiary information travel with every crypto-asset transfer between supervised institutions, without any threshold. The data must reach the beneficiary's institution, but nobody else. This project prepares an end-to-end encrypted travel rule message, checks its completeness against Swiss and EU rules, and commits to it so that an auditor can later verify, without reading it, that every transfer carried a complete message.

The design follows the working paper *A Confidential Travel Rule: End-to-End Encrypted Originator Data, Signed Receipts and Audit Without Plaintext Between Swiss and EU Crypto-Asset Service Providers* by Robin Lefebvre, included in [docs/paper/](docs/paper/) as PDF and Word files, with the provisions it cites in full in French. It is an ongoing working paper, updated as regulation and technology evolve.

## Goal

A working proof of concept on Ethereum Sepolia, then a limited mainnet proof of concept once the audit and legal gates are passed. See [docs/PILOT.md](docs/PILOT.md).

## What is in this repository

- `src/completeness.js`: completeness checks for Art. 10 GwV-FINMA and Art. 14 of Regulation (EU) 2023/1113 on IVMS101-shaped messages.
- `src/exchange.js`: the exchange. The originator refuses an incomplete message, commits to it with a secret salt and encrypts it for the receiving institution only. The receiver opens it, checks it under its own rules and signs a receipt (Ed25519) that names missing fields but holds no personal data. The auditor checks receipts against what is anchored on-chain.
- `src/kem.js`: end-to-end encryption with X25519 and ML-KEM-768 combined, from Node.js, the same code as project 09.
- `src/commitment.js`: salted commitment of the message.
- `contracts/TravelRuleAnchor.sol`: about 40 lines; links each transaction hash to the commitment of its message.
- `app/`: a local interface (Node.js, no framework) for the originator, the receiver and the auditor.
- `test/`: tests of the checks, encryption, receipts and audit; `test/foundry`: tests of the contract.

## What is deliberately not here (yet)

- The zero-knowledge proof of completeness ([circuits/README.md](circuits/README.md)). The pilot uses the receiver's signed receipt instead (see Design decisions).
- The transport layer. TRP (OpenVASP Association) stays the protocol; this project adds encryption, commitments and receipts on top.
- Sanctions screening, which needs fuzzy matching and human review and stays with the receiving institution on decrypted data.
- Legal persons as originators, and transfers to or from self-hosted wallets.

## Layout

```
src/                  checks, encryption, exchange and commitments (own code, Apache-2.0)
contracts/            TravelRuleAnchor.sol (own code)
script/Deploy.s.sol   Sepolia deployment (Foundry)
app/                  local interface
circuits/             specification of the zero-knowledge circuit (not implemented)
test/                 JavaScript tests; test/foundry: contract tests
deployments/          address of the Sepolia deployment, written on first start
docs/                 architecture, legal basis, sources, open questions, pilot plan
```

## Quick start

Requires **Node.js 24.7 or later** (ML-KEM-768 in `node:crypto`; with nvm: `nvm install 24`), and [Foundry](https://getfoundry.sh/) for the contract. No npm dependency.

```bash
git clone https://github.com/RobinLefebvreZH/confidential-travel-rule.git
cd confidential-travel-rule
git submodule update --init --depth 1
npm test
forge test
npm run ui
```

`npm run ui` works without any setting: messages, checks and receipts run locally, without transfers. It prints `http://127.0.0.1:8792`.

**Simple view:** `http://127.0.0.1:8792/easy` shows the same workflow one step at a time (prepare, encrypt, receipt, transfer, audit), for a first look or a demonstration. Choose a complete, minimal or incomplete message and a receiving institution in Switzerland or Germany to see what each rule accepts. It uses the same interface and the same safeguards as the detailed view.

**Detailed view**, from `http://127.0.0.1:8792`:

1. **check completeness** (originator): the Swiss rule, plus the EU rule when the receiver is in Germany. Empty a few fields to see the difference;
2. **encrypt and send the message**: refused if incomplete under Swiss law; otherwise committed and encrypted for the receiving institution;
3. **open and answer** (receiver): decrypts, checks under its own rules and signs a receipt, accepted or rejected. The message is shown once and never stored in clear;
4. **send the transfer and anchor** (originator, with Sepolia): only after an accepted receipt. A real Sepolia test transfer, then the commitment anchored with its transaction hash;
5. **audit all transfers** (auditor): checks each receipt's signature and decision, the anchored commitment and the transaction, without decrypting anything.

### Sepolia

Three Foundry keystores: the owner of the anchor (the originator institution), the wallet that sends the test transfers, and the wallet that receives them. The pilot reuses those of the other projects. Then:

```bash
cp .env.example .env
forge script script/Deploy.s.sol --rpc-url sepolia --account pilot-admin --broadcast --slow --skip-simulation --priority-gas-price 10000
npm run ui
```

Deploy only once: if `deployments/sepolia.json` already exists, the anchor is deployed and recorded, and the interface uses that address. The command sets no fee cap, because Sepolia's base fee varies by several orders of magnitude from one day to the next. Fill in `SEPOLIA_RPC_URL` in `.env` first (the same Alchemy URL as the other pilots). The sending wallet needs a little Sepolia ETH; each transfer moves at most 0.001. At startup, the interface asks for the keystore passwords and checks that the first account owns the anchor. If the anchoring fails after the transfer was sent, the same button anchors it later without sending a second transfer.

The pilot's anchor is [0x6b12c2a070716F7cdCf93D02E47dc13B3aE42320](https://sepolia.etherscan.io/address/0x6b12c2a070716F7cdCf93D02E47dc13B3aE42320#code). A second copy, [0x609d14189E356cA2177C20db4d56618fd3782E5F](https://sepolia.etherscan.io/address/0x609d14189E356cA2177C20db4d56618fd3782E5F#code), was deployed by mistake during the first run and is not used. The source code of both is verified on Etherscan: each link opens the **Contract** tab, where the published source can be read and compared with this repository.

## Design decisions

- **Signed receipt now, zero-knowledge proof later.** The receiving institution must read the message anyway, so its signed statement that the message was complete is a strong and simple proof for an auditor. A zero-knowledge circuit would make even that trust unnecessary, but it is new cryptographic code that needs a trusted setup and an audit. It stays the next step, specified in `circuits/README.md`.
- **Message before money.** The transfer can only be sent once the receiver has accepted the message. Art. 14 para. 4 TFR allows the information to travel before or at the same time as the transfer; sending it first lets the receiver refuse in time.
- **Swiss rule binds the sender, each receiver applies its own.** The originator refuses a message incomplete under Art. 10 GwV-FINMA and warns when the EU rule will not be met; a receiver in the EU applies Art. 14 TFR and rejects what it lacks.
- **Hybrid encryption.** Travel rule data must be kept for ten years (Art. 7 GwG); X25519 and ML-KEM-768 together protect it against later decryption by a quantum computer.
- **Only a salted commitment on-chain.** It links the message to the transaction without revealing it, even to someone who guesses names, because the salt is secret.
- **No own cryptography.** AES-256-GCM, X25519, ML-KEM-768, HKDF, SHA-256 and Ed25519 come from Node.js (OpenSSL). No npm dependency at all.

## Configuration

Copy `.env.example` to `.env` only for Sepolia. `.env` is ignored by git and must never contain a private key or any other secret value; keys stay in Foundry's encrypted keystore and passwords are typed at startup. See [SECURITY.md](SECURITY.md).

## Known limitations

- **The receipt is only as trustworthy as the receiver.** A receiver could sign "accepted" for an incomplete message. The zero-knowledge proof would remove that trust; until then, the receipt binds the receiver legally rather than mathematically.
- **The auditor cannot check that the message matches the transfer** (same addresses, same amount) without reading it. This is item 2 and 3 of the planned circuit.
- **Both institutions run on one computer in the pilot.** Their keys sit in `~/.local/share/confidential-travel-rule/keys` (owner-only, excluded from Time Machine on macOS). Public keys are exchanged out of band here; in practice through TRP and a trusted directory.
- **IVMS101 2020 field names.** IVMS101.2023 exists and the mapping should be checked against it.
- **EU rule for EU member states only.** EEA states outside the EU (Liechtenstein, Norway, Iceland) are treated as non-EU until the Regulation's status there is checked.
- **Public metadata.** Transfers on Sepolia are public, as on any public chain; the anchor adds only that a message existed for each.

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

Robin Lefebvre, Zurich. [github.com/RobinLefebvreZH](https://github.com/RobinLefebvreZH)
