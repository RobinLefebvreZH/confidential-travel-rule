# Pilot plan: Sepolia, then mainnet

The goal is a working proof of concept that shows the direction has real potential, while staying within the law at every step. Each phase ends at a gate. No gate is skipped.

## Phase 0: setup (this commit)

- Repository, licence, terms, security policy, CI with secret scanning.
- Minimal tested code skeleton and full legal basis.

## Phase 1: Sepolia pilot (testnet, synthetic data only)

- Done: end-to-end encryption between two test institutions (X25519 and ML-KEM-768, Node.js built-ins).
- Done: signed receipts from the receiving institution, Swiss and EU rules.
- Done: anchor contract on Sepolia storing commitment and transaction hash; real test transfers only after an accepted receipt.
- Done: auditor check of every transfer without any plaintext.
- To do: completeness circuit in Circom, reproducing `src/completeness.js` exactly; proving time measured per transfer.

**Gate 1:** all tests green in CI, no personal data anywhere, a short pilot report added to `docs/`.

## Phase 2: hardening

- External security audit of the own code by a recognised firm. Third-party libraries are used only in audited versions.
- Written legal opinion from a Swiss law firm on the questions in [OPEN_QUESTIONS.md](OPEN_QUESTIONS.md).
- Data protection impact assessment (Art. 22 FADP) where personal data will be processed.
- Where relevant, an informal exchange with the competent authority (see "Authorities" in OPEN_QUESTIONS.md).

**Gate 2:** audit findings closed, legal opinion positive or its conditions implemented.

## Budget for Phase 2 (estimated with Claude.ai)

Orders of magnitude in CHF, excluding VAT. They are not quotes: they assume a small, well-documented code base and Swiss or European providers, and they must be replaced by at least two written offers before Phase 2 starts.

| Item | Range in CHF (estimated with Claude.ai) |
|---|---|
| Security audit: Circom circuit and encryption layer | 30,000 to 80,000 |
| Legal opinion: GwV-FINMA, TFR, cross-border transfer | 10,000 to 25,000 |
| DPIA (Art. 22 DSG) | 3,000 to 8,000 |

Not included: mainnet transaction fees, fees of the Zama Relayer for FHE projects, hosting, and any FINMA licensing costs.


## Phase 3: mainnet proof of concept

- Ethereum mainnet. For FHE-based projects, a Zama Relayer API key is required.
- Limited scope: own test assets or a small, informed group of participants, low amounts, documented exit plan.
- Emergency controls active (pause, freeze, revocation) and held by a multi-signature wallet.
- No real investor, client or personal data before Gate 2 is passed. If the pilot would make the operator a financial intermediary or require a FINMA licence, it stays on test assets until that is resolved.

**Gate 3:** public report of the results, with the limits stated as clearly as the achievements.
