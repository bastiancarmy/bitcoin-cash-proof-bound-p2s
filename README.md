# Proof-Bound BCH P2S Demo

This repository demonstrates how **proof-bound spends** can be modeled in Bitcoin Cash P2S-style transactions.

It is a public, reviewable demo. It does **not** publish private prototype code, live Chipnet transaction evidence, private wallet state, private keys, real signatures, or a production private-note protocol.

The core story is simple:

```text
BCH P2S lets a coin be locked to a script commitment.
Proofs let that script enforce more than a signature.
The design question is not “do we need STARK?”
The design question is “what does this spend need to prove?”
```

---

## What this repository demonstrates

A BCH P2S-style transaction can be understood as a two-step pattern:

```text
1. Lock:
   commit to a script by hash.

2. Spend:
   reveal the script, provide the required witness/proof data,
   and let BCH validate the rules.
```

This repo demonstrates that shape with a proof-bound spend:

```text
public anchors
  -> statement/control digest
  -> proof or witness carrier
  -> P2S-style redeem path
  -> verifier checks the binding
```

The demo shows how a spend can carry:

```text
redeem bytecode
public anchors
statement/control digest
proof or witness chunks
signature placeholder
public key placeholder
```

and how a verifier can check that the spend is bound to the expected public data.

The important result is not that this repo proves production privacy. It does not.

The important result is:

```text
BCH P2S can carry proof-bound spend data in a compact, inspectable,
transaction-shaped way.
```

---

## The key question: what are you proving?

The proof system should be chosen based on the thing the transaction needs to prove.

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

Then pick the lightest proof system that satisfies that job.

---

## Proof type decision guide

### 1. Public anchor binding

Use this when the transaction only needs to prove:

```text
This spend is bound to these public anchors.
```

Examples:

```text
old root
packet hash
expiry height
transaction context
redeem bytecode hash
```

In this case, a full ZK proof is not required. Normal hash commitments and covenant checks may be enough.

This repo’s basic proof-bound anchor demo is in this category. It binds public anchors into a statement/control digest, then binds proof-shaped chunks to that statement. The verifier accepts the correct artifact and rejects a tampered proof chunk.

Use this proof style when the goal is:

```text
binding
integrity
replay resistance
transaction-context commitment
public covenant validation
```

Do not use it to claim private note validity.

---

### 2. Spend authorization

Use this when the transaction needs to prove:

```text
The spender is authorized to spend.
```

Today that usually means signature material. For a post-quantum direction, this could mean a PQ-friendly authorization witness instead of an ordinary ECDSA/Schnorr-style assumption.

A STARK is not automatically required here.

If the only private thing is “I am authorized,” then a simpler authorization proof or signature-like construction may be enough.

This repo models that slot with an unsigned signing plan. The fixture shows where the signature and public key would go, but intentionally does not include a real private key or real signature.

Use this proof style when the goal is:

```text
spend authority
key ownership
post-quantum authorization
script-controlled spending
```

Do not use it to prove hidden note validity unless the authorization witness is also designed to prove that relation.

---

### 3. Public computation proof

Use this when BCH needs to validate:

```text
A computation was performed correctly, and all inputs are public.
```

If the inputs are public, the proof may be much simpler than a private ZK proof. Sometimes the script can directly recompute the check. Sometimes a compact proof helps reduce on-chain work.

Examples:

```text
hash chain step
Merkle root update with public path
known public state transition
threshold or aggregation accounting with public data
```

A STARK may still be overkill here.

Use this proof style when the goal is:

```text
make validation cheaper
compress a public computation
keep the script small
avoid large repeated on-chain computation
```

---

### 4. Hidden-witness private validity proof

Use this when BCH must validate:

```text
The private spend is valid, but the witness must stay hidden.
```

For private notes, that means BCH should be convinced that the spender knows a valid note and is updating the private state correctly, without revealing:

```text
the note opening
the spend secret
the membership path
the nullifier derivation secret
the amount/value relation
recipient/change linkage
private packet contents
```

This is the category where a real proof system becomes necessary.

For long-term BCH Cloak-style private note transfer, this is the target if BCH must validate private note validity directly.

The proof system should be **post-quantum-friendly**, but it does not have to be STARK specifically.

Possible families include:

```text
STARK-family proofs
hash-based proof systems
MPC-in-the-head-style systems
other PQ-friendly hidden-witness constructions
```

Use this proof style when the goal is:

```text
private note ownership
nullifier correctness
hidden value relation
membership without revealing which note
recipient/change unlinkability
non-custodial aggregation without trusting aggregators
```

This is the hardest category and should be treated as an unresolved proof-system selection problem, not as something the current public demo already solves.

---

## Where STARK fits

STARK is one possible answer to the hidden-witness problem.

It is attractive because it can be designed around hash- and field-based assumptions, which makes it a plausible post-quantum-friendly candidate.

But STARK is not the architecture.

The architecture is:

```text
public statement
private witness
proof carrier
P2S verifier
BCH validation
```

STARK is only one possible backend for the proof carrier.

The public repo includes a STARK-shaped toy model to show where STARK-family objects would fit:

```text
trace commitment
composition commitment
FRI root
transcript challenge
query openings
proof digest
```

That model is explicitly **not** a real STARK. It has no AIR, no real trace constraints, no real polynomial commitments, no real FRI, no soundness claim, and no zero-knowledge claim.

The correct framing is:

```text
STARK-shaped extension point, not STARK proof.
```

---

## How to estimate proof sizes

The sizing method is:

```text
start with the transaction shell
measure the redeem bytecode
measure the statement/control bytes
measure the proof carrier
measure pushdata overhead
measure the final serialized transaction
```

This repo gives a baseline shell.

Current measured public demo sizes:

```text
basic proof carrier:
  1,218 bytes

statement + proof carrier:
  1,250 bytes

anchor-bound payload:
  1,338 bytes

sample proof-bound tx fixture:
  1,413 bytes

P2S proof-bound spend fixture:
  1,961 bytes

unsigned P2S signing-plan fixture:
  2,061 bytes
```

For a future proof family, replace the toy 1,218-byte proof carrier with the real proof size.

For example:

```text
If the real proof is 10 KB:
  estimated tx size is roughly current tx + (10 KB - 1,218 bytes)

If the real proof is 50 KB:
  estimated tx size is roughly current tx + (50 KB - 1,218 bytes)

If the real proof is 100 KB:
  estimated tx size is roughly current tx + (100 KB - 1,218 bytes)
```

Then add overhead for chunking.

Because BCH stack items have practical size limits, large proofs cannot be one giant push. They must be split into chunks. The current demo uses 406-byte chunks, which are comfortably below common stack item limits.

A simple estimator is:

```text
number of chunks = ceil(real_proof_bytes / 406)
```

That estimates carrier size. It does not answer whether the verifier is affordable. Verification cost must be measured separately.

---

## How provers and verifiers interact

The prover is off-chain.

The verifier is on-chain, or modeled as something the redeem script would enforce.

The prover’s job:

```text
take the statement
take the witness, if any
generate proof or witness data
split it into spendable chunks
build the unlocking stack
```

The verifier’s job:

```text
check the revealed script matches the P2S commitment
check public anchors
check statement/control binding
check proof/witness shape
check proof digest or proof validity
accept or reject the spend
```

This repo demonstrates that interaction in stub form. The verifier accepts a valid proof-bound artifact and rejects a tampered artifact. The P2S verifier also checks that the revealed redeem bytecode hash matches the P2S-style lock before checking the proof binding.

---

## What the unsigned transaction demonstrates

The unsigned transaction fixture shows what a proof-bound P2S spend looks like before private-key signing.

The stack layout is:

```text
signature_placeholder
public_key_placeholder
redeem_bytecode
anchor_preimage
statement_control
proof_chunk_0
proof_chunk_1
proof_chunk_2
```

This separates the roles clearly:

```text
prover:
  produces statement-bound proof or witness material

signer:
  authorizes the spend with private key material

transaction:
  carries redeem bytecode, public anchors, proof bytes, and signature material

verifier:
  checks the public binding rules before accepting the spend
```

The fixture is intentionally not signed and not broadcast-ready. It uses a dummy prevout, placeholder output, placeholder signature, and placeholder public key.

To turn this shape into a real transaction, an implementation would need to:

```text
replace the dummy prevout with a real UTXO
use the real P2S/covenant locking bytecode
compute the BCH signature preimage
sign externally with the private key
replace the signature placeholder
review fees and output policy
broadcast only after independent review
```

---

## How this folds into future private note transfer

For BCH Cloak-style private note transfer, the current repo provides the public mechanical skeleton:

```text
proof/witness bytes can be generated
proof/witness bytes can be chunked
proof/witness bytes can be bound to public anchors
proof/witness bytes can be inserted into a BCH-style input
a P2S-style redeem path can commit to the verifier
an unsigned signing plan can show where private-key authorization fits
a verifier simulator can accept good data and reject tampered data
```

The future private note system would replace the toy statement and toy proof with the real relation:

```text
old note root is anchored
old nullifier root is anchored
spender knows a valid note opening
spender knows spend authorization material
nullifier is derived correctly
new note commitments are well formed
value relation is valid
packet hash binds to encrypted recovery/output data
transaction context is bound
```

That future relation may use STARK-family proofs, hash/MPC-in-the-head-style proofs, another PQ-friendly proof system, or a hybrid construction.

This repo keeps that choice open.

---

## What this repository does not claim

This repository does not claim:

```text
production privacy
a live Chipnet transaction
a signed spendable transaction
a final ZKP
a real STARK
a PQ-STARK proof-size measurement
the private prototype method
BCH Cloak APNT completion
private note validity
ML-KEM packet-plane confidentiality
```

The repo demonstrates transaction shape, binding, sizing, and verifier flow. It does not claim final privacy or final proof-system security.

---

## The bigger story for BCH

This work points toward a future where BCH transactions can enforce richer rules without abandoning the UTXO model.

Not every advanced transaction needs a giant proof.

Not every advanced transaction needs STARK.

Instead, BCH transactions can choose the right proof for the job:

```text
For simple public binding:
  use hashes and covenant checks.

For authorization:
  use signatures or PQ-friendly authorization witnesses.

For public computation:
  use direct script checks or compact public proofs.

For hidden private note validity:
  use a post-quantum-friendly hidden-witness proof system.
```

P2S provides the commit-and-reveal container:

```text
commit to the verifier
reveal the verifier at spend time
carry the proof or witness in the unlocking bytecode
bind the proof to public chain anchors
let BCH accept or reject the spend
```

That opens a path toward:

```text
proof-bound BCH spends
post-quantum authorization experiments
packet recovery commitments
aggregation-intent binding
private note validity proofs
STARK-shaped or other PQ-friendly proof backends
more expressive covenant transactions
```

The future is not:

```text
every BCH transaction needs STARK.
```

The future is:

```text
BCH transactions can choose the right proof for the job.
```

---

## Running the demos

This repository is intentionally small. It uses plain Node.js scripts and Yarn package scripts.

### Requirements

```text
Node.js 20+
Yarn 4+
```

Install once after cloning:

```bash
yarn install
```

### Run the full test/demo suite

```bash
yarn build
yarn test
```

The test suite regenerates the public artifacts under `examples/` and `test-suite/generated/`.

### Basic proof-bound spend sizing

```bash
yarn demo:sizing
```

This demonstrates the smallest public proof-bound carrier shape:

```text
statement_control: 32 bytes
proof chunks:      3 x 406 bytes
proof carrier:     1,218 bytes
total payload:     1,250 bytes
```

Output:

```text
examples/proof-bound-spend-sizing.json
```

### Public anchor binding demo

```bash
yarn demo:anchor
```

This generates a proof-bound spend artifact where public anchors are hashed into a statement/control digest and bound to the proof carrier.

Outputs:

```text
test-suite/generated/proof-bound-anchor-spend-generated.json
examples/proof-bound-anchor-review.json
```

### Stub on-chain verifier simulation

```bash
yarn demo:verify
```

This simulates the covenant-side checks:

```text
anchor_preimage size
statement_control size
proof chunk sizes
statement/control anchor binding
proof digest binding
```

Output:

```text
examples/onchain-verifier-simulation.json
```

A negative test is also available:

```bash
yarn demo:verify:negative
```

It tampers with one proof chunk and expects the verifier simulation to reject it.

### Sample proof-bound transaction fixture

```bash
yarn demo:tx
```

This generates a BCH-style serialized transaction fixture showing where the proof carrier is placed in the input unlocking bytecode.

Outputs:

```text
examples/sample-proof-bound-transaction.hex
examples/sample-proof-bound-transaction-review.json
```

This transaction is intentionally not broadcast-ready. It uses a dummy prevout and placeholder output.

### P2S proof-bound spend demo

```bash
yarn demo:p2s
```

This demonstrates the P2S-style flow:

```text
redeem bytecode
  -> redeem bytecode hash
  -> P2S-style locking bytecode
  -> spend reveals redeem bytecode and proof-bound stack
  -> verifier checks the binding
```

Outputs:

```text
examples/p2s-proof-bound-spend-fixture.hex
examples/p2s-proof-bound-spend-review.json
examples/p2s-onchain-verifier-simulation.json
```

### Unsigned signing-plan fixture

```bash
yarn demo:unsigned-signing-plan
```

This shows what a P2S proof-bound transaction looks like before private-key signing.

The unlocking stack includes:

```text
signature_placeholder
public_key_placeholder
redeem_bytecode
anchor_preimage
statement_control
proof_chunk_0
proof_chunk_1
proof_chunk_2
```

Outputs:

```text
examples/unsigned-p2s-signing-plan.json
examples/unsigned-p2s-proof-bound-transaction.hex
```

This fixture does not include a private key or real signature.

### BCH transaction JSON fixture

```bash
yarn demo:tx-json
```

This decodes the unsigned transaction fixture into an easy-to-read BCH-style JSON view.

Outputs:

```text
examples/unsigned-p2s-proof-bound-transaction.hex
examples/unsigned-p2s-proof-bound-transaction.json
```

The JSON shows:

```text
version
inputs
outputs
locktime
dummy prevout
placeholder output
unlocking bytecode stack item names
stack item roles
stack item sizes
push opcodes
signing requirements
```

### STARK-shaped toy proof model

```bash
yarn demo:stark-shaped
```

This demonstrates where STARK-family-shaped objects would fit into the proof-bound spend pattern.

Outputs:

```text
test-suite/generated/stark-shaped-proof-bound-anchor-spend-generated.json
examples/stark-shaped-proof-bound-review.json
examples/stark-shaped-verifier-simulation.json
```

This is not a real STARK proof. It is a STARK-shaped toy carrier with explicit non-claims.

### Public safety checks before publishing

Before publishing or tagging a release, run:

```bash
yarn build
yarn test

find . -type f -size +1M -print
```

The large-file check should return nothing.

If using private calibration locally, confirm the generated private calibration report is not tracked:

```bash
git status --short | grep 'examples/private-calibration' || echo "private calibration remains untracked"
```

## One-sentence summary

This repository demonstrates how BCH P2S can carry and verify proof-bound spend data, and it provides a framework for deciding which kind of proof is actually needed: public hash binding for public facts, authorization proofs for spend control, and post-quantum-friendly hidden-witness proofs only when BCH must validate private note validity without seeing the private note data.
