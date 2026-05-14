# Proof-Bound BCH P2S Demo Report

Generated: 2026-05-14T19:38:52.096Z

This report summarizes the generated JSON artifacts in this repository.

The core demo shows how BCH P2S-style spends can carry proof-bound data:


```text
public anchors
  -> statement/control digest
  -> proof or witness carrier
  -> P2S-style redeem path
  -> verifier checks the binding
```


## What this proves

- A proof/witness carrier can be represented as chunked unlocking data.
- Public anchors can be bound into a statement/control digest.
- Proof chunks can be bound to that statement by digest.
- A P2S-style spend can reveal redeem bytecode and proof-bound stack data.
- A verifier simulation can accept valid proof-bound data and reject tampered data.
- Unsigned transaction fixtures can show where private-key signing would fit without publishing keys or signatures.

## What this does not prove

- This is not a live Chipnet transaction.
- This is not a signed spendable transaction.
- This is not production privacy.
- This is not a real STARK proof.
- This is not a final ZKP proof.
- This is not a PQ-STARK proof-size measurement.
- This does not disclose the private prototype method.

## Main generated reports

| Report | Purpose |
| --- | --- |
| 01-sizing.md | Summarizes proof carrier and transaction-size measurements. |
| 02-anchor-binding.md | Explains public anchor to statement/proof binding. |
| 03-verifier-results.md | Shows accept/reject verifier behavior. |
| 04-p2s-spend-shape.md | Explains the P2S-style redeem and spend structure. |
| 05-unsigned-transaction.md | Explains the unsigned transaction and signing placeholders. |
| 06-stark-shaped-extension.md | Explains the STARK-shaped toy extension and its boundaries. |
| 07-proof-family-decision-guide.md | Explains how to choose which proof family is needed. |
