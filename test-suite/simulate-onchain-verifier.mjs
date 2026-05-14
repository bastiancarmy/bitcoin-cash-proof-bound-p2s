#!/usr/bin/env node

import crypto from 'node:crypto';
import fs from 'node:fs';

const artifactPath =
  process.argv[2] ?? 'test-suite/generated/proof-bound-anchor-spend-generated.json';

const outPath =
  process.argv[3] ?? 'examples/onchain-verifier-simulation.json';

const sha256 = (...parts) => {
  const h = crypto.createHash('sha256');
  for (const part of parts) h.update(part);
  return h.digest();
};

const hexToBytes = (hex, label) => {
  if (typeof hex !== 'string' || !/^[0-9a-fA-F]*$/.test(hex) || hex.length % 2 !== 0) {
    throw new Error(`${label}: invalid hex`);
  }
  return Buffer.from(hex, 'hex');
};

const getStackItem = (artifact, name) => {
  const item = artifact.unlockingStack.find((entry) => entry.name === name);
  if (!item) throw new Error(`missing unlocking stack item: ${name}`);
  return hexToBytes(item.hex, name);
};

const pass = (check, details = {}) => ({
  check,
  passes: true,
  ...details,
});

const fail = (check, details = {}) => ({
  check,
  passes: false,
  ...details,
});

const artifact = JSON.parse(fs.readFileSync(artifactPath, 'utf8'));

const anchorPreimage = getStackItem(artifact, 'anchor_preimage');
const statementControl = getStackItem(artifact, 'statement_control');
const proofChunks = [0, 1, 2].map((index) =>
  getStackItem(artifact, `proof_chunk_${index}`)
);
const proofCarrier = Buffer.concat(proofChunks);

const checks = [];

checks.push(
  anchorPreimage.length === 88
    ? pass('anchor_preimage_size', { expectedBytes: 88, observedBytes: anchorPreimage.length })
    : fail('anchor_preimage_size', { expectedBytes: 88, observedBytes: anchorPreimage.length })
);

checks.push(
  statementControl.length === 32
    ? pass('statement_control_size', { expectedBytes: 32, observedBytes: statementControl.length })
    : fail('statement_control_size', { expectedBytes: 32, observedBytes: statementControl.length })
);

for (const [index, chunk] of proofChunks.entries()) {
  checks.push(
    chunk.length === 406
      ? pass(`proof_chunk_${index}_size`, { expectedBytes: 406, observedBytes: chunk.length })
      : fail(`proof_chunk_${index}_size`, { expectedBytes: 406, observedBytes: chunk.length })
  );
}

const anchorDigest = sha256(
  Buffer.from('proof-bound-anchor-v1', 'utf8'),
  anchorPreimage
);

const expectedStatementControl = sha256(
  Buffer.from('proof-bound-statement-v1', 'utf8'),
  anchorDigest
);

checks.push(
  expectedStatementControl.equals(statementControl)
    ? pass('statement_control_anchor_binding', {
        rule: 'statement_control == SHA256("proof-bound-statement-v1" || SHA256("proof-bound-anchor-v1" || anchor_preimage))',
        observedHex: statementControl.toString('hex'),
      })
    : fail('statement_control_anchor_binding', {
        expectedHex: expectedStatementControl.toString('hex'),
        observedHex: statementControl.toString('hex'),
      })
);

const proofDigest = sha256(
  Buffer.from('proof-bound-proof-digest-v1', 'utf8'),
  statementControl,
  proofCarrier
);

const expectedProofDigestHex = artifact.derivedBindings?.proofDigestHex;

checks.push(
  expectedProofDigestHex === proofDigest.toString('hex')
    ? pass('proof_digest_binding', {
        rule: 'proof_digest == SHA256("proof-bound-proof-digest-v1" || statement_control || proof_carrier)',
        observedHex: proofDigest.toString('hex'),
      })
    : fail('proof_digest_binding', {
        expectedHex: expectedProofDigestHex,
        observedHex: proofDigest.toString('hex'),
      })
);

const allChecksPass = checks.every((check) => check.passes);

const simulation = {
  generatedAt: new Date().toISOString(),
  mode: 'stub-onchain-verifier-simulation',
  artifact: artifactPath,
  allChecksPass,
  simulatedVmResult: allChecksPass ? 'accept' : 'reject',
  verifierBoundary: {
    modelsBchCovenantValidation: true,
    executesRealBchVm: false,
    verifiesRealZkp: false,
    disclosesPrivateMethod: false,
    note:
      'This simulator models public covenant checks over stack item sizes and statement/proof digest binding. It is not the private verifier method and not a full BCH VM interpreter.'
  },
  stackShape: {
    anchorPreimageBytes: anchorPreimage.length,
    statementControlBytes: statementControl.length,
    proofChunkBytes: proofChunks.map((chunk) => chunk.length),
    proofCarrierBytes: proofCarrier.length,
    unlockingPushPayloadBytes:
      anchorPreimage.length + statementControl.length + proofCarrier.length
  },
  derived: {
    anchorDigestHex: anchorDigest.toString('hex'),
    statementControlHex: statementControl.toString('hex'),
    proofDigestHex: proofDigest.toString('hex')
  },
  checks,
  nonClaims: [
    'This is a stub on-chain verifier simulation only.',
    'This does not execute the BCH VM.',
    'This does not verify a final ZKP proof.',
    'This does not measure a PQ-STARK verifier.',
    'This does not disclose the private prototype method.',
    'This does not publish or validate a live Chipnet transaction.'
  ]
};

fs.mkdirSync('examples', { recursive: true });
fs.writeFileSync(outPath, `${JSON.stringify(simulation, null, 2)}\n`);

console.log(JSON.stringify({
  wrote: outPath,
  simulatedVmResult: simulation.simulatedVmResult,
  allChecksPass,
  stackShape: simulation.stackShape,
}, null, 2));

process.exit(allChecksPass ? 0 : 1);
