# P2S Proof-Bound Spend Shape

Generated: 2026-05-14T19:38:52.100Z

This report explains how the public proof-bound artifact is folded into a P2S-style spend.

## P2S model

| Field | Value |
| --- | --- |
| redeem bytecode bytes | 545 |
| redeem bytecode sha256 | 18a9f424e71ffc989c57a727fa3b14221fbd23edc403dcbc48f800b8ad696d04 |
| P2S locking bytecode bytes | 35 |
| broadcast ready | false |


```text
This is a public P2S-style script-hash commitment model. It is not a live locking script from the private prototype.
```


## Spend transaction fixture

| Field | Value |
| --- | --- |
| bytes | 1961 |
| txid if serialized | 0ce4fa0d25a5fdff4476d663d849b6c4dc58b0ac16b173e5dc238f558969006a |
| hex path | examples/p2s-proof-bound-spend-fixture.hex |
| broadcast ready | false |


```text
Spends a dummy prevout and uses a placeholder output. Demonstrates P2S-style proof inclusion only.
```


## Unlocking stack

| Name | Bytes | Push opcode |
| --- | --- | --- |
| redeem_bytecode | 545 | OP_PUSHDATA2 |
| anchor_preimage | 88 | OP_PUSHDATA1 |
| statement_control | 32 | direct-push |
| proof_chunk_0 | 406 | OP_PUSHDATA2 |
| proof_chunk_1 | 406 | OP_PUSHDATA2 |
| proof_chunk_2 | 406 | OP_PUSHDATA2 |

## P2S verifier result

| Field | Value |
| --- | --- |
| simulated result | accept |
| all checks pass | true |
| redeem bytecode bytes | 545 |
| P2S locking bytecode bytes | 35 |
