# Proof-Bound Public Anchor Demo

This repository demonstrates a minimal public proof-bound BCH spend template,
toy prover, and public anchor-binding simulator.

It is intentionally structured as a small review/demo repository: a template
JSON, deterministic generators, and public review artifacts.

## What this demonstrates

The demo shows how a proof carrier may bind to public chain anchors through a
statement/control digest.

Modeled binding chain:

```text
anchor_preimage =
  prevoutTxid ||
  prevoutIndex ||
  lockDigest ||
  spendPurpose ||
  anchorHeight

anchor_digest =
  SHA256("proof-bound-anchor-v1" || anchor_preimage)

statement_control =
  SHA256("proof-bound-statement-v1" || anchor_digest)

proof_carrier =
  toy_prover(statement_control)

proof_digest =
  SHA256("proof-bound-proof-digest-v1" || statement_control || proof_carrier)

## Sample transaction fixture

The repo can generate a BCH-style serialized transaction fixture showing where
the proof carrier is included:

```bash
yarn demo:tx
