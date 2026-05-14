# STARK-Shaped Extension Report

Generated: 2026-05-14T19:38:52.100Z

This report explains the STARK-shaped toy proof model.

This repository does not implement a real STARK proof. The STARK-shaped model exists to show where STARK-family objects would fit into the proof-bound P2S pattern.

## Boundary

| Field | Value |
| --- | --- |
| familyShape | STARK-like transcript shape |
| realAir | false |
| realTraceConstraints | false |
| realPolynomialCommitments | false |
| realFri | false |
| realFiatShamirSecurityAnalysis | false |
| realZeroKnowledge | false |
| realSoundnessClaim | false |
| note | This is a STARK-shaped toy proof carrier. It demonstrates where STARK-family commitments, transcript challenges, query openings, and carrier bytes would be bound to public anchors. |

## Binding chain


```text
anchor_preimage = prevoutTxid || prevoutIndex || lockDigest || spendPurpose || anchorHeight
anchor_digest = SHA256("proof-bound-anchor-v1" || anchor_preimage)
statement_control = SHA256("proof-bound-stark-shaped-statement-v1" || anchor_digest)
trace_commitment = toy_commit(trace_rows)
composition_commitment = toy_commit(statement_control, trace_commitment)
fri_root = toy_commit(statement_control, trace_commitment, composition_commitment)
transcript_challenge = toy_fiat_shamir(anchor_digest, statement_control, trace_commitment, composition_commitment, fri_root)
proof_carrier = toy_expand(stark_shaped_transcript)
proof_digest = SHA256(domain || statement_control || STARK-shaped fields || proof_carrier)
```


## Sizing

| Item | Bytes |
| --- | --- |
| anchorPreimageBytes | 88 |
| statementControlBytes | 32 |
| proofChunkCount | 3 |
| proofChunkBytes | 406 |
| proofCarrierBytes | 1218 |
| unlockingPushPayloadBytes | 1338 |

## Covenant checks

| Check | Passes | Rule |
| --- | --- | --- |
| anchor_preimage_size | true |  |
| statement_control_anchor_binding | true | statement_control == SHA256("proof-bound-stark-shaped-statement-v1" || SHA256("proof-bound-anchor-v1" || anchor_preimage)) |
| trace_commitment_present | true |  |
| composition_commitment_present | true |  |
| fri_root_present | true |  |
| transcript_challenge_present | true |  |
| proof_chunk_sizes | true | each proof chunk must be 406 bytes |
| stark_shaped_proof_digest_binding | true | proof_digest == SHA256(domain || statement_control || trace_commitment || composition_commitment || fri_root || transcript_challenge || proof_carrier) |

## Verifier result

| Field | Value |
| --- | --- |
| simulated result | accept |
| all checks pass | true |
| implements real STARK | false |
| verifies real STARK | false |

## Plain-English meaning

The model includes fields shaped like a STARK transcript:

- trace commitment
- composition commitment
- FRI root
- transcript challenge
- query openings
- proof digest

But these are deterministic toy fields. They are not a real AIR, real trace constraints, real polynomial commitments, real FRI, a soundness proof, or a zero-knowledge proof.
