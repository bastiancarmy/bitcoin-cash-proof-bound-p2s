#!/usr/bin/env node

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const outDir = process.argv[2] ?? 'test-suite/generated';
fs.mkdirSync(outDir, { recursive: true });

const PROOF_CHUNK_COUNT = 3;
const PROOF_CHUNK_BYTES = 406;
const PROOF_CARRIER_BYTES = PROOF_CHUNK_COUNT * PROOF_CHUNK_BYTES;
const STATEMENT_BYTES = 32;

const toyWitness = {
  kind: 'public-toy-witness-v1',
  note: 'This is a public deterministic toy witness. It is not the private prototype witness and not a real ZKP witness.',
  publicInputs: {
    covenantId: 'proof-bound-spend-template-v1',
    spendPurpose: 'size-demonstration',
    proofSystemLabel: 'toy-proof-carrier',
    carrierShape: '32 + 3x406'
  }
};

const canonicalWitness = JSON.stringify(toyWitness);
const statement = crypto.createHash('sha256').update(canonicalWitness).digest();

const u32le = (value) => {
  const buf = Buffer.alloc(4);
  buf.writeUInt32LE(value >>> 0, 0);
  return buf;
};

const expandDeterministicBytes = (label, seed, length) => {
  const out = Buffer.alloc(length);
  let offset = 0;
  let counter = 0;

  while (offset < length) {
    const block = crypto
      .createHash('sha256')
      .update(label)
      .update(seed)
      .update(u32le(counter))
      .digest();

    block.copy(out, offset);
    offset += block.length;
    counter += 1;
  }

  return out.subarray(0, length);
};

const proofCarrier = expandDeterministicBytes(
  'public-toy-proof-carrier-v1',
  statement,
  PROOF_CARRIER_BYTES
);

const chunks = Array.from({ length: PROOF_CHUNK_COUNT }, (_, index) => {
  const start = index * PROOF_CHUNK_BYTES;
  const end = start + PROOF_CHUNK_BYTES;
  const bytes = proofCarrier.subarray(start, end);

  return {
    index,
    bytes: bytes.length,
    sha256Hex: crypto.createHash('sha256').update(bytes).digest('hex'),
    hex: bytes.toString('hex')
  };
});

const unlockingStackShape = [
  {
    name: 'statement_control',
    bytes: STATEMENT_BYTES,
    sha256Hex: crypto.createHash('sha256').update(statement).digest('hex'),
    hex: statement.toString('hex')
  },
  ...chunks.map((chunk) => ({
    name: `proof_chunk_${chunk.index}`,
    bytes: chunk.bytes,
    sha256Hex: chunk.sha256Hex,
    hex: chunk.hex
  }))
];

const report = {
  generatedAt: new Date().toISOString(),
  mode: 'public-toy-prover-demo',
  publishesActualMethod: false,
  publishesLiveChipnetTx: false,
  statementControlBytes: STATEMENT_BYTES,
  proofChunkCount: PROOF_CHUNK_COUNT,
  proofChunkBytes: PROOF_CHUNK_BYTES,
  proofCarrierBytes: PROOF_CARRIER_BYTES,
  unlockingPushPayloadBytes: STATEMENT_BYTES + PROOF_CARRIER_BYTES,
  toyWitness,
  unlockingStackShape,
  txTemplateShape: {
    versionBytes: 4,
    inputCount: 1,
    outputCount: 1,
    inputUnlockingPayloadBytes: STATEMENT_BYTES + PROOF_CARRIER_BYTES,
    note: 'Template shape only. This is not a signed transaction and not a live Chipnet transaction.'
  },
  nonClaims: [
    'This is a toy deterministic prover for public sizing only.',
    'This is not the private prototype prover.',
    'This is not a final ZKP proof.',
    'This is not a PQ-STARK proof-size measurement.',
    'This does not publish a live Chipnet transaction.',
    'This does not publish signed transaction hex.',
    'This does not disclose the private method.'
  ]
};

const outPath = path.join(outDir, 'proof-bound-spend-generated.json');
fs.writeFileSync(outPath, `${JSON.stringify(report, null, 2)}\n`);

fs.mkdirSync('examples', { recursive: true });
fs.writeFileSync(
  'examples/proof-bound-spend-review.json',
  `${JSON.stringify({
    name: 'Proof-Bound Spend Review',
    generatedFrom: outPath,
    publicShape: {
      statementControlPushBytes: STATEMENT_BYTES,
      proofChunks: `${PROOF_CHUNK_COUNT} x ${PROOF_CHUNK_BYTES}`,
      proofCarrierBytes: PROOF_CARRIER_BYTES,
      unlockingPushPayloadBytes: STATEMENT_BYTES + PROOF_CARRIER_BYTES
    },
    includedInSpendInput: unlockingStackShape.map(({ name, bytes, sha256Hex }) => ({
      name,
      bytes,
      sha256Hex
    })),
    scope: {
      included: [
        'toy prover generation',
        'statement/control derivation',
        'proof-carrier chunking',
        'spend-input carrier sizing'
      ],
      excluded: [
        'actual private prototype prover',
        'private method',
        'live Chipnet txids',
        'signed transaction hex',
        'wallet state',
        'production privacy claims'
      ]
    }
  }, null, 2)}\n`
);

console.log(JSON.stringify({
  wrote: outPath,
  review: 'examples/proof-bound-spend-review.json',
  statementControlBytes: STATEMENT_BYTES,
  proofChunkCount: PROOF_CHUNK_COUNT,
  proofChunkBytes: PROOF_CHUNK_BYTES,
  proofCarrierBytes: PROOF_CARRIER_BYTES,
  unlockingPushPayloadBytes: STATEMENT_BYTES + PROOF_CARRIER_BYTES
}, null, 2));
