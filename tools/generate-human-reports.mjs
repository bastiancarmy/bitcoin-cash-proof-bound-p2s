import fs from 'node:fs';
import path from 'node:path';

const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));

const writeReport = (file, text) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, `${text.trim()}\n`);
};

const exists = (file) => fs.existsSync(file);

const bullet = (items) => items.map((item) => `- ${item}`).join('\n');

const code = (text) => `\n\`\`\`text\n${text.trim()}\n\`\`\`\n`;

const table = (headers, rows) => {
  const header = `| ${headers.join(' | ')} |`;
  const sep = `| ${headers.map(() => '---').join(' | ')} |`;
  const body = rows.map((row) => `| ${row.join(' | ')} |`).join('\n');
  return [header, sep, body].join('\n');
};

const generatedAt = () => new Date().toISOString();

const requireFile = (file) => {
  if (!exists(file)) {
    throw new Error(`Missing required artifact: ${file}. Run yarn test first.`);
  }
};

const artifacts = {
  sizing: 'examples/proof-bound-spend-sizing.json',
  anchor: 'examples/proof-bound-anchor-review.json',
  verifier: 'examples/onchain-verifier-simulation.json',
  verifierNegative: 'examples/onchain-verifier-negative-simulation.json',
  sampleTx: 'examples/sample-proof-bound-transaction-review.json',
  p2s: 'examples/p2s-proof-bound-spend-review.json',
  p2sVerifier: 'examples/p2s-onchain-verifier-simulation.json',
  signingPlan: 'examples/unsigned-p2s-signing-plan.json',
  txJson: 'examples/unsigned-p2s-proof-bound-transaction.json',
  starkShaped: 'examples/stark-shaped-proof-bound-review.json',
  starkVerifier: 'examples/stark-shaped-verifier-simulation.json',
};

for (const file of Object.values(artifacts)) {
  requireFile(file);
}

const sizing = readJson(artifacts.sizing);
const anchor = readJson(artifacts.anchor);
const verifier = readJson(artifacts.verifier);
const verifierNegative = readJson(artifacts.verifierNegative);
const sampleTx = readJson(artifacts.sampleTx);
const p2s = readJson(artifacts.p2s);
const p2sVerifier = readJson(artifacts.p2sVerifier);
const signingPlan = readJson(artifacts.signingPlan);
const txJson = readJson(artifacts.txJson);
const starkShaped = readJson(artifacts.starkShaped);
const starkVerifier = readJson(artifacts.starkVerifier);

writeReport('reports/00-overview.md', `
# Proof-Bound BCH P2S Demo Report

Generated: ${generatedAt()}

This report summarizes the generated JSON artifacts in this repository.

The core demo shows how BCH P2S-style spends can carry proof-bound data:

${code(`
public anchors
  -> statement/control digest
  -> proof or witness carrier
  -> P2S-style redeem path
  -> verifier checks the binding
`)}

## What this proves

${bullet([
  'A proof/witness carrier can be represented as chunked unlocking data.',
  'Public anchors can be bound into a statement/control digest.',
  'Proof chunks can be bound to that statement by digest.',
  'A P2S-style spend can reveal redeem bytecode and proof-bound stack data.',
  'A verifier simulation can accept valid proof-bound data and reject tampered data.',
  'Unsigned transaction fixtures can show where private-key signing would fit without publishing keys or signatures.',
])}

## What this does not prove

${bullet([
  'This is not a live Chipnet transaction.',
  'This is not a signed spendable transaction.',
  'This is not production privacy.',
  'This is not a real STARK proof.',
  'This is not a final ZKP proof.',
  'This is not a PQ-STARK proof-size measurement.',
  'This does not disclose the private prototype method.',
])}

## Main generated reports

${table(
  ['Report', 'Purpose'],
  [
    ['01-sizing.md', 'Summarizes proof carrier and transaction-size measurements.'],
    ['02-anchor-binding.md', 'Explains public anchor to statement/proof binding.'],
    ['03-verifier-results.md', 'Shows accept/reject verifier behavior.'],
    ['04-p2s-spend-shape.md', 'Explains the P2S-style redeem and spend structure.'],
    ['05-unsigned-transaction.md', 'Explains the unsigned transaction and signing placeholders.'],
    ['06-stark-shaped-extension.md', 'Explains the STARK-shaped toy extension and its boundaries.'],
    ['07-proof-family-decision-guide.md', 'Explains how to choose which proof family is needed.'],
  ]
)}
`);

writeReport('reports/01-sizing.md', `
# Sizing Report

Generated: ${generatedAt()}

This report summarizes the public sizing artifacts.

## Proof-bound carrier

${table(
  ['Item', 'Bytes'],
  [
    ['statement_control', String(sizing.proofBoundSpend.statementControlBytes)],
    ['proof_chunk_count', String(sizing.proofBoundSpend.proofChunkCount)],
    ['proof_chunk_bytes', String(sizing.proofBoundSpend.proofChunkBytes)],
    ['proof_carrier', String(sizing.proofBoundSpend.proofCarrierBytes)],
    ['unlocking_push_payload', String(sizing.proofBoundSpend.unlockingPushPayloadBytes)],
  ]
)}

## Comparison to 40 KB estimate

${table(
  ['Item', 'Value'],
  [
    ['claimed minimum bytes', String(sizing.comparison.claimedMinimumBytes)],
    ['demonstrated public carrier bytes', String(sizing.comparison.demonstratedPublicCarrierBytes)],
    ['ratio vs 40 KB', String(sizing.comparison.ratioVs40000)],
  ]
)}

Important boundary:

${code(sizing.comparison.note)}

## Transaction fixture sizes

${table(
  ['Fixture', 'Bytes'],
  [
    ['sample proof-bound transaction', String(sampleTx.sizing.transactionBytes)],
    ['sample unlocking bytecode', String(sampleTx.sizing.unlockingBytecodeBytes)],
    ['P2S proof-bound spend fixture', String(p2s.spendTxFixture.bytes)],
    ['P2S unlocking bytecode', String(p2s.unlockingBytecode.bytes)],
    ['unsigned P2S transaction fixture', String(signingPlan.unsignedTransactionFixture.bytes)],
    ['unsigned P2S unlocking bytecode', String(signingPlan.sizing.unsignedUnlockingBytecodeBytes)],
  ]
)}

## How to estimate future proof-family sizes

Replace the current toy proof carrier with the real proof size:

${code(`
estimated_tx_size =
  current_tx_size
  - current_toy_proof_carrier_bytes
  + real_proof_bytes
  + additional_pushdata_or_chunking_overhead
`)}

Current toy proof carrier:

${code(`${sizing.proofBoundSpend.proofCarrierBytes} bytes`)}

Using the current 406-byte chunk size:

${code(`
chunk_count = ceil(real_proof_bytes / 406)
`)}

This estimates carrier size only. It does not estimate verifier execution cost.
`);

writeReport('reports/02-anchor-binding.md', `
# Public Anchor Binding Report

Generated: ${generatedAt()}

This report explains how the demo binds public anchors into proof-bound spend data.

## Binding chain

${code(anchor.bindingChain.join('\n'))}

## Public anchor model

${table(
  ['Field', 'Value'],
  Object.entries(anchor.publicAnchorModel).map(([key, value]) => [
    key,
    typeof value === 'string' ? value : JSON.stringify(value),
  ])
)}

## Covenant checks

${table(
  ['Check', 'Passes', 'Rule'],
  anchor.covenantChecks.map((check) => [
    check.check,
    String(check.passes),
    check.rule ?? '',
  ])
)}

## Sizing

${table(
  ['Item', 'Bytes'],
  Object.entries(anchor.sizing).map(([key, value]) => [key, String(value)])
)}

## Included

${bullet(anchor.scope.included)}

## Excluded

${bullet(anchor.scope.excluded)}
`);

writeReport('reports/03-verifier-results.md', `
# Verifier Simulation Report

Generated: ${generatedAt()}

The verifier simulation models the covenant-side checks over public anchors,
statement/control bytes, proof chunk sizes, and proof digest binding.

It does not execute the real BCH VM and does not verify a final ZKP.

## Positive case

${table(
  ['Field', 'Value'],
  [
    ['artifact', verifier.artifact],
    ['simulated result', verifier.simulatedVmResult],
    ['all checks pass', String(verifier.allChecksPass)],
    ['proof carrier bytes', String(verifier.stackShape.proofCarrierBytes)],
    ['unlocking push payload bytes', String(verifier.stackShape.unlockingPushPayloadBytes)],
  ]
)}

## Positive checks

${table(
  ['Check', 'Passes'],
  verifier.checks.map((check) => [check.check, String(check.passes)])
)}

## Negative/tamper case

${table(
  ['Field', 'Value'],
  [
    ['artifact', verifierNegative.artifact],
    ['simulated result', verifierNegative.simulatedVmResult],
    ['all checks pass', String(verifierNegative.allChecksPass)],
  ]
)}

## Negative checks

${table(
  ['Check', 'Passes'],
  verifierNegative.checks.map((check) => [check.check, String(check.passes)])
)}

The negative case is important because it demonstrates that changing proof data breaks the binding and causes rejection.
`);

writeReport('reports/04-p2s-spend-shape.md', `
# P2S Proof-Bound Spend Shape

Generated: ${generatedAt()}

This report explains how the public proof-bound artifact is folded into a P2S-style spend.

## P2S model

${table(
  ['Field', 'Value'],
  [
    ['redeem bytecode bytes', String(p2s.p2sModel.redeemBytecodeBytes)],
    ['redeem bytecode sha256', p2s.p2sModel.redeemBytecodeSha256Hex],
    ['P2S locking bytecode bytes', String(p2s.p2sModel.p2sLockingBytecodeBytes)],
    ['broadcast ready', String(p2s.broadcastReady)],
  ]
)}

${code(p2s.p2sModel.note)}

## Spend transaction fixture

${table(
  ['Field', 'Value'],
  [
    ['bytes', String(p2s.spendTxFixture.bytes)],
    ['txid if serialized', p2s.spendTxFixture.txidIfSerializedHex],
    ['hex path', p2s.spendTxFixture.hexPath],
    ['broadcast ready', String(p2s.spendTxFixture.broadcastReady)],
  ]
)}

${code(p2s.spendTxFixture.reasonNotBroadcastReady)}

## Unlocking stack

${table(
  ['Name', 'Bytes', 'Push opcode'],
  p2s.unlockingBytecode.stackItems.map((item) => [
    item.name,
    String(item.bytes),
    item.pushOpcode,
  ])
)}

## P2S verifier result

${table(
  ['Field', 'Value'],
  [
    ['simulated result', p2sVerifier.simulatedVmResult],
    ['all checks pass', String(p2sVerifier.allChecksPass)],
    ['redeem bytecode bytes', String(p2sVerifier.p2s.redeemBytecodeBytes)],
    ['P2S locking bytecode bytes', String(p2sVerifier.p2s.p2sLockingBytecodeBytes)],
  ]
)}
`);

writeReport('reports/05-unsigned-transaction.md', `
# Unsigned Transaction Report

Generated: ${generatedAt()}

This report explains the unsigned P2S proof-bound transaction fixture.

The fixture is intentionally not signed and not broadcast-ready.

## Transaction summary

${table(
  ['Field', 'Value'],
  [
    ['mode', txJson.mode],
    ['bytes', String(txJson.bytes)],
    ['txid if serialized', txJson.txidIfSerializedHex],
    ['signed', String(txJson.signed)],
    ['broadcast ready', String(txJson.broadcastReady)],
    ['hex path', txJson.hexPath],
  ]
)}

## Input/output summary

${table(
  ['Field', 'Value'],
  [
    ['version', String(txJson.transaction.version)],
    ['input count', String(txJson.transaction.inputs.length)],
    ['output count', String(txJson.transaction.outputs.length)],
    ['locktime', String(txJson.transaction.locktime)],
    ['input unlocking bytecode bytes', String(txJson.transaction.inputs[0].unlockingBytecode.bytes)],
    ['output value sats', txJson.transaction.outputs[0].valueSats],
    ['output locking bytecode', txJson.transaction.outputs[0].lockingBytecode.hex],
  ]
)}

## Unlocking stack

${table(
  ['Index', 'Name', 'Role', 'Bytes', 'Push opcode', 'Signed'],
  txJson.transaction.inputs[0].unlockingBytecode.stackItems.map((item) => [
    String(item.index),
    item.name ?? '',
    item.role ?? '',
    String(item.bytes ?? ''),
    item.pushOpcode ?? '',
    item.signed === undefined ? '' : String(item.signed),
  ])
)}

## Signing status

${table(
  ['Field', 'Value'],
  [
    ['private key included', String(txJson.signingStatus.privateKeyIncluded)],
    ['signature included', String(txJson.signingStatus.signatureIncluded)],
    ['signature placeholder bytes', String(txJson.signingStatus.signaturePlaceholderBytes)],
    ['public key placeholder bytes', String(txJson.signingStatus.publicKeyPlaceholderBytes)],
    ['required signer', txJson.signingStatus.requiredSigner],
  ]
)}

## Steps to make real

${bullet(txJson.signingStatus.stepsToMakeReal)}

## Non-claims

${bullet(txJson.nonClaims)}
`);

writeReport('reports/06-stark-shaped-extension.md', `
# STARK-Shaped Extension Report

Generated: ${generatedAt()}

This report explains the STARK-shaped toy proof model.

This repository does not implement a real STARK proof. The STARK-shaped model exists to show where STARK-family objects would fit into the proof-bound P2S pattern.

## Boundary

${table(
  ['Field', 'Value'],
  Object.entries(starkShaped.proofSystemBoundary).map(([key, value]) => [
    key,
    typeof value === 'string' ? value : String(value),
  ])
)}

## Binding chain

${code(starkShaped.bindingChain.join('\n'))}

## Sizing

${table(
  ['Item', 'Bytes'],
  Object.entries(starkShaped.sizing).map(([key, value]) => [key, String(value)])
)}

## Covenant checks

${table(
  ['Check', 'Passes', 'Rule'],
  starkShaped.covenantChecks.map((check) => [
    check.check,
    String(check.passes),
    check.rule ?? '',
  ])
)}

## Verifier result

${table(
  ['Field', 'Value'],
  [
    ['simulated result', starkVerifier.simulatedVmResult],
    ['all checks pass', String(starkVerifier.allChecksPass)],
    ['implements real STARK', String(starkVerifier.implementsRealStark)],
    ['verifies real STARK', String(starkVerifier.verifiesRealStark)],
  ]
)}

## Plain-English meaning

The model includes fields shaped like a STARK transcript:

${bullet([
  'trace commitment',
  'composition commitment',
  'FRI root',
  'transcript challenge',
  'query openings',
  'proof digest',
])}

But these are deterministic toy fields. They are not a real AIR, real trace constraints, real polynomial commitments, real FRI, a soundness proof, or a zero-knowledge proof.
`);

writeReport('reports/07-proof-family-decision-guide.md', `
# Proof Family Decision Guide

Generated: ${generatedAt()}

The proof family should be chosen based on what the transaction needs to prove.

Do not start with:

${code('Should we use STARK?')}

Start with:

${code(`
What must BCH validate?
What can be public?
What must stay private?
What assumptions do we want long-term?
`)}

## Decision table

${table(
  ['Goal', 'Is full STARK required?', 'Likely proof style'],
  [
    [
      'Public anchor binding only',
      'No',
      'Hash commitments and covenant checks',
    ],
    [
      'Post-quantum spend authorization only',
      'No',
      'PQ-friendly authorization witness or signature-like construction',
    ],
    [
      'Public computation with public inputs',
      'Usually no',
      'Direct script checks or compact public proof',
    ],
    [
      'Private note validity with hidden witness',
      'Some hidden-witness proof is required, but not necessarily STARK',
      'PQ-friendly ZK/proof system such as STARK-family, hash-based, MPC-in-the-head-style, or another suitable construction',
    ],
  ]
)}

## Short version

${code(`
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
`)}

## Why this matters

The public demo proves the transaction shape and binding flow. It does not force the long-term protocol to use one proof family.

That keeps the development path flexible:

${bullet([
  'start with public proof-bound P2S mechanics',
  'measure carrier and transaction sizes',
  'define the private note relation separately',
  'benchmark PQ-friendly proof families against that relation',
  'only then choose the production proof backend',
])}
`);

writeReport('reports/README.md', `
# Reports

Generated: ${generatedAt()}

This directory contains human-readable Markdown reports generated from the JSON artifacts in \`examples/\` and \`test-suite/generated/\`.

Run:

${code('yarn reports')}

Reports:

${bullet([
  '[00-overview.md](./00-overview.md)',
  '[01-sizing.md](./01-sizing.md)',
  '[02-anchor-binding.md](./02-anchor-binding.md)',
  '[03-verifier-results.md](./03-verifier-results.md)',
  '[04-p2s-spend-shape.md](./04-p2s-spend-shape.md)',
  '[05-unsigned-transaction.md](./05-unsigned-transaction.md)',
  '[06-stark-shaped-extension.md](./06-stark-shaped-extension.md)',
  '[07-proof-family-decision-guide.md](./07-proof-family-decision-guide.md)',
])}
`);

console.log(JSON.stringify({
  wrote: [
    'reports/README.md',
    'reports/00-overview.md',
    'reports/01-sizing.md',
    'reports/02-anchor-binding.md',
    'reports/03-verifier-results.md',
    'reports/04-p2s-spend-shape.md',
    'reports/05-unsigned-transaction.md',
    'reports/06-stark-shaped-extension.md',
    'reports/07-proof-family-decision-guide.md',
  ],
}, null, 2));
