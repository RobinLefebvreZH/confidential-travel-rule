# Open questions and bottlenecks

This list is meant to be read before each milestone. Items are removed only when answered with a source.

## Legal

- Would FINMA and audit firms accept proof-based sampling in the regulatory audit, or will they still require plaintext review?
- Which safeguard under Art. 16 FADP applies when the beneficiary VASP sits in a state without an adequacy decision?
- Does an encrypted message sent 'before, simultaneously or concurrently' satisfy Art. 14 para. 4 TFR for EU counterparties in all cases?

## Technical

- Field names follow IVMS101 (2020). IVMS101.2023 exists; the mapping should be checked against it.
- Proof generation time per transfer must stay within seconds.
- Both institutions must support the extension; without network effects it remains a bilateral improvement.
- End-to-end encryption: the pilot uses Node.js built-ins (X25519 as in RFC 9180 DHKEM, plus ML-KEM-768), not a full HPKE implementation. Interoperability with other institutions would need a common, standard format.
- Would an auditor accept the receiver's signed receipt as evidence of completeness until the zero-knowledge proof exists?
- Key directory: how institutions find and trust each other's encryption and signing keys (TRP, a registry, certificates).

## Common to all six projects

- **Audit before any real use.** Own code is small on purpose so that a Swiss audit stays affordable, but it has not been audited.
- **Legislation moves.** The legal texts in `LEGAL_BASIS.md` are dated. Re-check them on Fedlex and EUR-Lex before relying on them.
- **No personal data in this repository, ever,** including in tests, issues and pull requests.
- **Terms under Swiss law.** A choice of law and forum binds a person only if it was agreed. Publishing terms next to an open-source licence may not bind every user, in particular consumers and users domiciled in the EU or EFTA, where international conventions can apply. To be confirmed in the legal opinion of Phase 2.
- **Authorities.** No contact yet. Usual routes: an advance tax ruling requested in writing from the ESTV; the FDPIC for data protection questions; for Lex Koller, the authority designated by the canton where the property lies; FINMA's FinTech desk for licensing questions. Ideally through the law firm that writes the Phase 2 opinion.
- **Mainnet and licensing.** Running a pilot with third-party participants or assets can make the operator a financial intermediary under the AMLA or require a FINMA licence. The pilot stays on own test assets until this is clarified.
- **Attribution.** Apache-2.0 allows commercial reuse. It protects authorship through the NOTICE file, the ban on using the author's name for endorsement, and Swiss moral rights (Art. 9 URG). A clause forbidding sale outright would make the project no longer open source.
