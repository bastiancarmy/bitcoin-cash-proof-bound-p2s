# Verifier Simulation Report

Generated: 2026-05-14T19:38:52.100Z

The verifier simulation models the covenant-side checks over public anchors,
statement/control bytes, proof chunk sizes, and proof digest binding.

It does not execute the real BCH VM and does not verify a final ZKP.

## Positive case

| Field | Value |
| --- | --- |
| artifact | test-suite/generated/proof-bound-anchor-spend-generated.json |
| simulated result | accept |
| all checks pass | true |
| proof carrier bytes | 1218 |
| unlocking push payload bytes | 1338 |

## Positive checks

| Check | Passes |
| --- | --- |
| anchor_preimage_size | true |
| statement_control_size | true |
| proof_chunk_0_size | true |
| proof_chunk_1_size | true |
| proof_chunk_2_size | true |
| statement_control_anchor_binding | true |
| proof_digest_binding | true |

## Negative/tamper case

| Field | Value |
| --- | --- |
| artifact | test-suite/generated/proof-bound-anchor-spend-tampered.json |
| simulated result | reject |
| all checks pass | false |

## Negative checks

| Check | Passes |
| --- | --- |
| anchor_preimage_size | true |
| statement_control_size | true |
| proof_chunk_0_size | true |
| proof_chunk_1_size | true |
| proof_chunk_2_size | true |
| statement_control_anchor_binding | true |
| proof_digest_binding | false |

The negative case is important because it demonstrates that changing proof data breaks the binding and causes rejection.
