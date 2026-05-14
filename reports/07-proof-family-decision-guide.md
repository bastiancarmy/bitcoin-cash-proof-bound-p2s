# Proof Family Decision Guide

Generated: 2026-05-14T19:38:52.101Z

The proof family should be chosen based on what the transaction needs to prove.

Do not start with:


```text
Should we use STARK?
```


Start with:


```text
What must BCH validate?
What can be public?
What must stay private?
What assumptions do we want long-term?
```


## Decision table

| Goal | Is full STARK required? | Likely proof style |
| --- | --- | --- |
| Public anchor binding only | No | Hash commitments and covenant checks |
| Post-quantum spend authorization only | No | PQ-friendly authorization witness or signature-like construction |
| Public computation with public inputs | Usually no | Direct script checks or compact public proof |
| Private note validity with hidden witness | Some hidden-witness proof is required, but not necessarily STARK | PQ-friendly ZK/proof system such as STARK-family, hash-based, MPC-in-the-head-style, or another suitable construction |

## Short version


```text
STARK is a possible tool, not a requirement.

For public facts:
  use hashes and covenant checks.

For spend authority:
  use signatures or PQ-friendly authorization witnesses.

For hidden private note validity:
  use a post-quantum-friendly hidden-witness proof system.

For complex private state transitions:
  STARK-family is one candidate, but the backend should be chosen by
  proof size, verifier cost, BCH constraints, and security assumptions.
```


## Why this matters

The public demo proves the transaction shape and binding flow. It does not force the long-term protocol to use one proof family.

That keeps the development path flexible:

- start with public proof-bound P2S mechanics
- measure carrier and transaction sizes
- define the private note relation separately
- benchmark PQ-friendly proof families against that relation
- only then choose the production proof backend
