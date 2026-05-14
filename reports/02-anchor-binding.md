# Public Anchor Binding Report

Generated: 2026-05-14T19:38:52.099Z

This report explains how the demo binds public anchors into proof-bound spend data.

## Binding chain


```text
anchor_preimage = prevoutTxid || prevoutIndex || lockDigest || spendPurpose || anchorHeight
anchor_digest = SHA256("proof-bound-anchor-v1" || anchor_preimage)
statement_control = SHA256("proof-bound-statement-v1" || anchor_digest)
proof_carrier = toy_prover(statement_control)
proof_digest = SHA256("proof-bound-proof-digest-v1" || statement_control || proof_carrier)
```


## Public anchor model

| Field | Value |
| --- | --- |
| kind | public-anchor-simulator-v1 |
| note | Dummy public anchors only. These are not live txids and not private prototype values. |
| prevoutTxidHex | 1111111111111111111111111111111111111111111111111111111111111111 |
| prevoutIndex | 0 |
| lockDigestHex | 2222222222222222222222222222222222222222222222222222222222222222 |
| spendPurposeHex | 70726f6f662d626f756e642d64656d6f |
| anchorHeight | 123456 |

## Covenant checks

| Check | Passes | Rule |
| --- | --- | --- |
| anchor_preimage_size | true |  |
| anchor_digest | true | SHA256("proof-bound-anchor-v1" || anchor_preimage) |
| statement_control_binding | true | statement_control == SHA256("proof-bound-statement-v1" || anchor_digest) |
| proof_chunk_sizes | true | each proof chunk must be 406 bytes |
| proof_digest_binding | true | proof_digest == SHA256("proof-bound-proof-digest-v1" || statement_control || proof_carrier) |

## Sizing

| Item | Bytes |
| --- | --- |
| anchorPreimageBytes | 88 |
| statementControlBytes | 32 |
| proofChunkCount | 3 |
| proofChunkBytes | 406 |
| proofCarrierBytes | 1218 |
| unlockingPushPayloadBytes | 1338 |

## Included

- public anchor simulator
- statement/control binding
- toy proof carrier generation
- proof chunking
- covenant validation model
- spend-input sizing

## Excluded

- actual private prototype source code
- actual private prover
- live Chipnet txids
- signed transaction hex
- wallet state
- confidential spend implementation
- production privacy claims
