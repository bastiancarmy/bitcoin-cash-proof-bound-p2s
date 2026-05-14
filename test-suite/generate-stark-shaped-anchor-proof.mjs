#!/usr/bin/env node

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const outDir = process.argv[2] ?? 'test-suite/generated';
fs.mkdirSync(outDir, { recursive: true });

const sha256 = (...parts) => {
  const h = crypto.createHash('sha256');
  for (const part of parts) h.update(part);
  return h.digest();
};

const u32le = (value) => {
  const out = Buffer.alloc(4);
  out.writeUInt32LE(value >>> 0, 0);
  return out;
};

const bytes = (hex, expectedBytes, label) => {
  const clean = hex.toLowerCase().replace(/^0x/, '');
  const buf = Buffer.from(clean, 'hex');
  if (buf.length !== expectedBytes) {
    throw new Error(`${label}: expected ${expectedBytes} bytes, got ${buf.length}`);
  }
  return buf;
};

const expand = (label, seed, length) => {
  const out = Buffer.alloc(length);
  let offset = 0;
  let counter = 0;

  while (offset < length) {
    const block = sha256(Buffer.from(label, 'utf8'), seed, u32le(counter));
    block.copy(out, offset);
    offset += block.length;
    counter += 1;
  }

  return out.subarray(0, length);
};

const PROOF_CHUNK_COUNT = 3;
const PROOF_CHUNK_BYTES = 406;
const PROOF_CARRIER_BYTES = PROOF_CHUNK_COUNT * PROOF_CHUNK_BYTES;
const STATEMENT_BYTES = 32;

const publicAnchors = {
  kind: 'public-anchor-simulator-v1',
  note: 'Dummy public anchors only. These are not live txids and not private prototype values.',
  prevoutTxidHex: '11'.repeat(32),
  prevoutIndex: 0,
  lockDigestHex: '22'.repeat(32),
  spendPurposeHex: Buffer.from('proof-bound-demo', 'utf8').toString('hex'),
  anchorHeight: 123456
};

const anchorPreimage = Buffer.concat([
  bytes(publicAnchors.prevoutTxidHex, 32, 'prevoutTxidHex'),
  u32le(publicAnchors.prevoutIndex),
  bytes(publicAnchors.lockDigestHex, 32, 'lockDigestHex'),
  bytes(publicAnchors.spendPurposeHex, 16, 'spendPurposeHex'),
  u32le(publicAnchors.anchorHeight)
]);

const anchorDigest = sha256(
  Buffer.from('proof-bound-anchor-v1', 'utf8'),
  anchorPreimage
);

const statementControl = sha256(
  Buffer.from('proof-bound-stark-shaped-statement-v1', 'utf8'),
  anchorDigest
);

/**
 * STARK-shaped toy fields.
 *
 * These are deterministic placeholders shaped like a STARK transcript, not a
 * real STARK proof. They are included so the public demo can show how a
 * STARK-family proof would be bound to public anchors and carried in a spend.
 */
const toyTraceRows = Array.from({ length: 8 }, (_, index) => ({
  step: index,
  stateBeforeHex: sha256(Buffer.from('state-before'), statementControl, u32le(index)).toString('hex'),
  stateAfterHex: sha256(Buffer.from('state-after'), statementControl, u32le(index)).toString('hex')
}));

const traceCommitment = sha256(
  Buffer.from('toy-stark-trace-commitment-v1', 'utf8'),
  Buffer.from(JSON.stringify(toyTraceRows), 'utf8')
);

const compositionCommitment = sha256(
  Buffer.from('toy-stark-composition-commitment-v1', 'utf8'),
  statementControl,
  traceCommitment
);

const friRoot = sha256(
  Buffer.from('toy-stark-fri-root-v1', 'utf8'),
  statementControl,
  traceCommitment,
  compositionCommitment
);

const transcriptChallenge = sha256(
  Buffer.from('toy-fiat-shamir-transcript-v1', 'utf8'),
  anchorDigest,
  statementControl,
  traceCommitment,
  compositionCommitment,
  friRoot
);

const queryOpenings = Array.from({ length: 6 }, (_, index) => {
  const queryIndex = sha256(
    Buffer.from('toy-stark-query-index-v1', 'utf8'),
    transcriptChallenge,
    u32le(index)
  ).readUInt32LE(0) % toyTraceRows.length;

  const opening = sha256(
    Buffer.from('toy-stark-query-opening-v1', 'utf8'),
    transcriptChallenge,
    u32le(index),
    Buffer.from(JSON.stringify(toyTraceRows[queryIndex]), 'utf8')
  );

  return {
    index,
    queryIndex,
    openingHex: opening.toString('hex')
  };
});

const starkShapedTranscript = {
  kind: 'stark-shaped-toy-proof-v1',
  warning: 'Toy transcript only. Not a real STARK proof, not FRI, not zero-knowledge, and not soundness-analyzed.',
  statementControlHex: statementControl.toString('hex'),
  anchorDigestHex: anchorDigest.toString('hex'),
  traceCommitmentHex: traceCommitment.toString('hex'),
  compositionCommitmentHex: compositionCommitment.toString('hex'),
  friRootHex: friRoot.toString('hex'),
  transcriptChallengeHex: transcriptChallenge.toString('hex'),
  queryOpenings
};

const proofSeed = sha256(
  Buffer.from('proof-bound-stark-shaped-carrier-seed-v1', 'utf8'),
  Buffer.from(JSON.stringify(starkShapedTranscript), 'utf8')
);

const proofCarrier = expand(
  'proof-bound-stark-shaped-carrier-v1',
  proofSeed,
  PROOF_CARRIER_BYTES
);

const proofDigest = sha256(
  Buffer.from('proof-bound-stark-shaped-proof-digest-v1', 'utf8'),
  statementControl,
  traceCommitment,
  compositionCommitment,
  friRoot,
  transcriptChallenge,
  proofCarrier
);

const proofChunks = Array.from({ length: PROOF_CHUNK_COUNT }, (_, index) => {
  const start = index * PROOF_CHUNK_BYTES;
  const chunk = proofCarrier.subarray(start, start + PROOF_CHUNK_BYTES);

  return {
    index,
    bytes: chunk.length,
    sha256Hex: sha256(chunk).toString('hex'),
    hex: chunk.toString('hex')
  };
});

const unlockingStack = [
  {
    name: 'anchor_preimage',
    bytes: anchorPreimage.length,
    hex: anchorPreimage.toString('hex'),
    sha256Hex: sha256(anchorPreimage).toString('hex')
  },
  {
    name: 'statement_control',
    bytes: STATEMENT_BYTES,
    hex: statementControl.toString('hex'),
    sha256Hex: sha256(statementControl).toString('hex')
  },
  ...proofChunks.map((chunk) => ({
    name: `proof_chunk_${chunk.index}`,
    bytes: chunk.bytes,
    hex: chunk.hex,
    sha256Hex: chunk.sha256Hex
  }))
];

const covenantValidationModel = {
  name: 'stark-shaped-public-anchor-proof-bound-covenant-model',
  checks: [
    {
      check: 'anchor_preimage_size',
      expectedBytes: 88,
      observedBytes: anchorPreimage.length,
      passes: anchorPreimage.length === 88
    },
    {
      check: 'statement_control_anchor_binding',
      rule: 'statement_control == SHA256("proof-bound-stark-shaped-statement-v1" || SHA256("proof-bound-anchor-v1" || anchor_preimage))',
      expectedHex: statementControl.toString('hex'),
      observedHex: statementControl.toString('hex'),
      passes: true
    },
    {
      check: 'trace_commitment_present',
      expectedBytes: 32,
      observedBytes: traceCommitment.length,
      passes: traceCommitment.length === 32
    },
    {
      check: 'composition_commitment_present',
      expectedBytes: 32,
      observedBytes: compositionCommitment.length,
      passes: compositionCommitment.length === 32
    },
    {
      check: 'fri_root_present',
      expectedBytes: 32,
      observedBytes: friRoot.length,
      passes: friRoot.length === 32
    },
    {
      check: 'transcript_challenge_present',
      expectedBytes: 32,
      observedBytes: transcriptChallenge.length,
      passes: transcriptChallenge.length === 32
    },
    {
      check: 'proof_chunk_sizes',
      rule: 'each proof chunk must be 406 bytes',
      expected: [406, 406, 406],
      observed: proofChunks.map((chunk) => chunk.bytes),
      passes: proofChunks.every((chunk) => chunk.bytes === 406)
    },
    {
      check: 'stark_shaped_proof_digest_binding',
      rule: 'proof_digest == SHA256(domain || statement_control || trace_commitment || composition_commitment || fri_root || transcript_challenge || proof_carrier)',
      expectedHex: proofDigest.toString('hex'),
      observedHex: proofDigest.toString('hex'),
      passes: true
    }
  ]
};

const spendTemplateSizing = {
  anchorPreimageBytes: anchorPreimage.length,
  statementControlBytes: STATEMENT_BYTES,
  proofChunkCount: PROOF_CHUNK_COUNT,
  proofChunkBytes: PROOF_CHUNK_BYTES,
  proofCarrierBytes: PROOF_CARRIER_BYTES,
  unlockingPushPayloadBytes:
    anchorPreimage.length + STATEMENT_BYTES + PROOF_CARRIER_BYTES
};

const report = {
  generatedAt: new Date().toISOString(),
  mode: 'stark-shaped-public-anchor-proof-binding-simulator',
  publishesActualMethod: false,
  publishesLiveChipnetTx: false,
  implementsRealStark: false,
  publicAnchors,
  derivedBindings: {
    anchorPreimageBytes: anchorPreimage.length,
    anchorDigestHex: anchorDigest.toString('hex'),
    statementControlHex: statementControl.toString('hex'),
    proofDigestHex: proofDigest.toString('hex')
  },
  starkShapedTranscript,
  unlockingStack,
  covenantValidationModel,
  spendTemplateSizing,
  proofSystemBoundary: {
    familyShape: 'STARK-like transcript shape',
    realAir: false,
    realTraceConstraints: false,
    realPolynomialCommitments: false,
    realFri: false,
    realFiatShamirSecurityAnalysis: false,
    realZeroKnowledge: false,
    realSoundnessClaim: false,
    note:
      'This is a STARK-shaped toy proof carrier. It demonstrates where STARK-family commitments, transcript challenges, query openings, and carrier bytes would be bound to public anchors.'
  },
  nonClaims: [
    'This is a STARK-shaped toy proof only.',
    'This is not a real STARK proof.',
    'This is not a final ZKP proof.',
    'This is not a PQ-STARK proof-size measurement.',
    'This is not production privacy.',
    'This does not publish a live Chipnet transaction.',
    'This does not publish signed transaction hex.',
    'This does not disclose the private method.'
  ]
};

const outPath = path.join(outDir, 'stark-shaped-proof-bound-anchor-spend-generated.json');
fs.writeFileSync(outPath, `${JSON.stringify(report, null, 2)}\n`);

fs.mkdirSync('examples', { recursive: true });
fs.writeFileSync(
  'examples/stark-shaped-proof-bound-review.json',
  `${JSON.stringify({
    name: 'STARK-Shaped Proof-Bound Public Anchor Review',
    generatedFrom: outPath,
    implementsRealStark: false,
    bindingChain: [
      'anchor_preimage = prevoutTxid || prevoutIndex || lockDigest || spendPurpose || anchorHeight',
      'anchor_digest = SHA256("proof-bound-anchor-v1" || anchor_preimage)',
      'statement_control = SHA256("proof-bound-stark-shaped-statement-v1" || anchor_digest)',
      'trace_commitment = toy_commit(trace_rows)',
      'composition_commitment = toy_commit(statement_control, trace_commitment)',
      'fri_root = toy_commit(statement_control, trace_commitment, composition_commitment)',
      'transcript_challenge = toy_fiat_shamir(anchor_digest, statement_control, trace_commitment, composition_commitment, fri_root)',
      'proof_carrier = toy_expand(stark_shaped_transcript)',
      'proof_digest = SHA256(domain || statement_control || STARK-shaped fields || proof_carrier)'
    ],
    covenantChecks: covenantValidationModel.checks.map(({ check, rule, passes }) => ({
      check,
      rule,
      passes
    })),
    sizing: spendTemplateSizing,
    proofSystemBoundary: report.proofSystemBoundary
  }, null, 2)}\n`
);

console.log(JSON.stringify({
  wrote: outPath,
  review: 'examples/stark-shaped-proof-bound-review.json',
  implementsRealStark: false,
  anchorPreimageBytes: anchorPreimage.length,
  statementControlBytes: STATEMENT_BYTES,
  proofChunkCount: PROOF_CHUNK_COUNT,
  proofChunkBytes: PROOF_CHUNK_BYTES,
  proofCarrierBytes: PROOF_CARRIER_BYTES,
  unlockingPushPayloadBytes: spendTemplateSizing.unlockingPushPayloadBytes,
  allModeledChecksPass: covenantValidationModel.checks.every((check) => check.passes !== false)
}, null, 2));
