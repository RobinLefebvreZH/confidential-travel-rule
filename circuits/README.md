# Completeness circuit (not implemented yet)

Until it exists, the pilot relies on the receiving institution's signed receipt (`src/exchange.js`, README, Design decisions).

This folder will hold the zero-knowledge circuit that proves, without revealing the message, that:

1. the mandatory fields required by Art. 10 GwV-FINMA (and, where relevant, Art. 14 of Regulation (EU) 2023/1113) are present and non-empty;
2. the originator account in the message equals the sending address of the on-chain transfer;
3. the amount and asset in the message equal the on-chain transfer;
4. the originator fields carry a valid signature of the originator VASP's KYC system;
5. the committed message is the one anchored with the transaction hash.

Planned tooling: [Circom](https://github.com/iden3/circom) with the Groth16 proving system, following the circuit design and audit practice of [Semaphore](https://github.com/semaphore-protocol/semaphore). The circuit must be audited before any production use, because a faulty constraint can make a false statement provable.

The plaintext checks in `src/completeness.js` are the reference specification that the circuit must reproduce exactly.
