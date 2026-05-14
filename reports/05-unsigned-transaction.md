# Unsigned Transaction Report

Generated: 2026-05-14T19:38:52.100Z

This report explains the unsigned P2S proof-bound transaction fixture.

The fixture is intentionally not signed and not broadcast-ready.

## Transaction summary

| Field | Value |
| --- | --- |
| mode | unsigned-p2s-proof-bound-bch-transaction-json |
| bytes | 2061 |
| txid if serialized | 9d8941393214cf1fe684b557400c4a5b847cda8681488a46317d235cbede3374 |
| signed | false |
| broadcast ready | false |
| hex path | examples/unsigned-p2s-proof-bound-transaction.hex |

## Input/output summary

| Field | Value |
| --- | --- |
| version | 2 |
| input count | 1 |
| output count | 1 |
| locktime | 0 |
| input unlocking bytecode bytes | 1998 |
| output value sats | 1000 |
| output locking bytecode | 51 |

## Unlocking stack

| Index | Name | Role | Bytes | Push opcode | Signed |
| --- | --- | --- | --- | --- | --- |
| 0 | signature_placeholder | to-be-signed | 65 | direct-push | false |
| 1 | public_key_placeholder | public-key-placeholder | 33 | direct-push | false |
| 2 | redeem_bytecode | p2s-redeem-bytecode | 545 | OP_PUSHDATA2 |  |
| 3 | anchor_preimage | public-anchor | 88 | OP_PUSHDATA1 |  |
| 4 | statement_control | proof-binding-statement | 32 | direct-push |  |
| 5 | proof_chunk_0 | proof-carrier | 406 | OP_PUSHDATA2 |  |
| 6 | proof_chunk_1 | proof-carrier | 406 | OP_PUSHDATA2 |  |
| 7 | proof_chunk_2 | proof-carrier | 406 | OP_PUSHDATA2 |  |

## Signing status

| Field | Value |
| --- | --- |
| private key included | false |
| signature included | false |
| signature placeholder bytes | 65 |
| public key placeholder bytes | 33 |
| required signer | owner/spender private key |

## Steps to make real

- replace dummy prevout with a real UTXO locked by the P2S proof-bound covenant
- replace placeholder public key with the signer public key expected by the redeem bytecode
- compute the actual BCH signature preimage for input 0
- sign externally with the private key
- replace signature_placeholder with the real signature plus sighash byte
- review fee/output policy before broadcast

## Non-claims

- This JSON describes an unsigned fixture transaction.
- This is not a signed transaction.
- This is not broadcast-ready.
- This does not include a private key.
- This does not include a real signature.
- This does not publish a live Chipnet transaction.
- This does not disclose the private prototype method.
