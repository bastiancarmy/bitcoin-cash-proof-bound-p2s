#!/usr/bin/env node

import fs from 'node:fs';
import path from 'node:path';

const outPath = process.argv[2] ?? 'examples/proof-bound-spend-sizing.json';

const statementControlBytes = 32;
const proofChunkCount = 3;
const proofChunkBytes = 406;
const proofCarrierBytes = proofChunkCount * proofChunkBytes;
const unlockingPushPayloadBytes = statementControlBytes + proofCarrierBytes;

const report = {
  generatedAt: new Date().toISOString(),
  mode: 'public-sizing-demo',
  publishesLiveChipnetTx: false,
  publishesActualMethod: false,
  template: 'proof-bound-spend-template.json',
  proofBoundSpend: {
    statementControlBytes,
    proofChunkCount,
    proofChunkBytes,
    proofCarrierBytes,
    unlockingPushPayloadBytes
  },
  comparison: {
    claimedMinimumBytes: 40000,
    demonstratedPublicCarrierBytes: unlockingPushPayloadBytes,
    ratioVs40000: Number((unlockingPushPayloadBytes / 40000).toFixed(6)),
    note: 'This compares the public carrier footprint only, not a full transaction and not a final ZKP/PQ-STARK proof system.'
  },
  nonClaims: [
    'This is public size accounting only.',
    'This is not the full private prototype method.',
    'This is not a final ZKP proof.',
    'This is not a PQ-STARK proof-size measurement.',
    'This is not production privacy.',
    'This does not publish a live Chipnet transaction.',
    'This does not publish signed transaction hex.',
    'This does not implement BCH Cloak APNT.'
  ]
};

fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, `${JSON.stringify(report, null, 2)}\n`);

console.log(JSON.stringify({
  wrote: outPath,
  statementControlBytes,
  proofChunkCount,
  proofChunkBytes,
  proofCarrierBytes,
  unlockingPushPayloadBytes,
  ratioVs40000: report.comparison.ratioVs40000
}, null, 2));
