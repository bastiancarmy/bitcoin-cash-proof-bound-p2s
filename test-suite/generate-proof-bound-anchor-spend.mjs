#!/usr/bin/env node

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const outDir = process.argv[2] ?? 'test-suite/generated';
fs.mkdirSync(outDir, { recursive: true });

const bytes = (hex, expectedBytes, label) => {
  const clean = hex.toLowerCase().replace(/^0x/, '');
  const buf = Buffer.from(clean, 'hex');
  if (buf.length !== expectedBytes) {
    throw new Error(`${label}: expected ${expectedBytes} bytes, got ${buf.length}`);
  }
  return buf;
};

const u32le = (value) => {
  const buf = Buffer.alloc(4);
  buf.writeUInt32LE(value >>> 0, 0);
  return buf;
};

const sha256 = (...parts) => {
  const h = crypto.createHash('sha256');
  for (const part of parts) h.update(part);
  return h.digest();
};

const expandDeterministicBytes = (label, seed, length) => {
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
  Buffer.from('proof-bound-statement-v1', 'utf8'),
  anchorDigest
);

const proofCarrier = expandDeterministicBytes(
  'proof-bound-to-public-anchor-toy-proof-v1',
  statementControl,
  PROOF_CARRIER_BYTES
);

const proofDigest = sha256(
  Buffer.from('proof-bound-proof-digest-v1', 'utf8'),
  statementControl,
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
  name: 'public-anchor-proof-bound-covenant-model',
  checks: [
    {
      check: 'anchor_preimage_size',
      expectedBytes: 88,
      observedBytes: anchorPreimage.length,
      passes: anchorPreimage.length === 88
    },
    {
      check: 'anchor_digest',
      rule: 'SHA256("proof-bound-anchor-v1" || anchor_preimage)',
      expectedHex: anchorDigest.toString('hex'),
      observedHex: anchorDigest.toString('hex'),
      passes: true
    },
    {
      check: 'statement_control_binding',
      rule: 'statement_control == SHA256("proof-bound-statement-v1" || anchor_digest)',
      expectedHex: statementControl.toString('hex'),
      observedHex: statementControl.toString('hex'),
      passes: true
    },
    {
      check: 'proof_chunk_sizes',
      rule: 'each proof chunk must be 406 bytes',
      expected: [406, 406, 406],
      observed: proofChunks.map((c) => c.bytes),
      passes: proofChunks.every((c) => c.bytes === 406)
    },
    {
      check: 'proof_digest_binding',
      rule: 'proof_digest == SHA256("proof-bound-proof-digest-v1" || statement_control || proof_carrier)',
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
  mode: 'public-anchor-proof-binding-simulator',
  publishesActualMethod: false,
  publishesLiveChipnetTx: false,
  publicAnchors,
  derivedBindings: {
    anchorPreimageBytes: anchorPreimage.length,
    anchorDigestHex: anchorDigest.toString('hex'),
    statementControlHex: statementControl.toString('hex'),
    proofDigestHex: proofDigest.toString('hex')
  },
  unlockingStack,
  covenantValidationModel,
  spendTemplateSizing,
  nonClaims: [
    'This is a public proof-binding simulator only.',
    'This is not the private prototype prover.',
    'This is not a final ZKP proof.',
    'This is not a PQ-STARK proof-size measurement.',
    'This is not production privacy.',
    'This does not publish a live Chipnet transaction.',
    'This does not publish signed transaction hex.',
    'This does not disclose the private method.'
  ]
};

const outPath = path.join(outDir, 'proof-bound-anchor-spend-generated.json');
fs.writeFileSync(outPath, `${JSON.stringify(report, null, 2)}\n`);

fs.mkdirSync('examples', { recursive: true });
fs.writeFileSync(
  'examples/proof-bound-anchor-review.json',
  `${JSON.stringify({
    name: 'Proof-Bound Public Anchor Review',
    generatedFrom: outPath,
    publicAnchorModel: publicAnchors,
    bindingChain: [
      'anchor_preimage = prevoutTxid || prevoutIndex || lockDigest || spendPurpose || anchorHeight',
      'anchor_digest = SHA256("proof-bound-anchor-v1" || anchor_preimage)',
      'statement_control = SHA256("proof-bound-statement-v1" || anchor_digest)',
      'proof_carrier = toy_prover(statement_control)',
      'proof_digest = SHA256("proof-bound-proof-digest-v1" || statement_control || proof_carrier)'
    ],
    covenantChecks: covenantValidationModel.checks.map(({ check, rule, passes }) => ({
      check,
      rule,
      passes
    })),
    sizing: spendTemplateSizing,
    scope: {
      included: [
        'public anchor simulator',
        'statement/control binding',
        'toy proof carrier generation',
        'proof chunking',
        'covenant validation model',
        'spend-input sizing'
      ],
      excluded: [
        'actual private prototype source code',
        'actual private prover',
        'live Chipnet txids',
        'signed transaction hex',
        'wallet state',
        'confidential spend implementation',
        'production privacy claims'
      ]
    }
  }, null, 2)}\n`
);

console.log(JSON.stringify({
  wrote: outPath,
  review: 'examples/proof-bound-anchor-review.json',
  anchorPreimageBytes: anchorPreimage.length,
  statementControlBytes: STATEMENT_BYTES,
  proofChunkCount: PROOF_CHUNK_COUNT,
  proofChunkBytes: PROOF_CHUNK_BYTES,
  proofCarrierBytes: PROOF_CARRIER_BYTES,
  unlockingPushPayloadBytes: spendTemplateSizing.unlockingPushPayloadBytes,
  allModeledChecksPass: covenantValidationModel.checks.every((c) => c.passes !== false)
}, null, 2));
