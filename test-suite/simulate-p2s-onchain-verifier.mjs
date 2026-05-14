#!/usr/bin/env node

import crypto from 'node:crypto';
import fs from 'node:fs';

const artifactPath =
  process.argv[2] ?? 'test-suite/generated/proof-bound-anchor-spend-generated.json';

const p2sReviewPath =
  process.argv[3] ?? 'examples/p2s-proof-bound-spend-review.json';

const outPath =
  process.argv[4] ?? 'examples/p2s-onchain-verifier-simulation.json';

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

const check = (name, passes, details = {}) => ({
  check: name,
  passes,
  ...details
});

const artifact = JSON.parse(fs.readFileSync(artifactPath, 'utf8'));
const p2sReview = JSON.parse(fs.readFileSync(p2sReviewPath, 'utf8'));

const anchorPreimage = getStackItem(artifact, 'anchor_preimage');
const statementControl = getStackItem(artifact, 'statement_control');
const proofChunks = [0, 1, 2].map((index) =>
  getStackItem(artifact, `proof_chunk_${index}`)
);
const proofCarrier = Buffer.concat(proofChunks);

// Recreate the public redeem model exactly as the P2S generator does.
const redeemModel = {
  kind: 'proof-bound-public-anchor-redeem-bytecode-v1',
  verifier: 'stub-public-anchor-proof-binding',
  expectedAnchorPreimageBytes: 88,
  expectedStatementControlBytes: 32,
  expectedProofChunkBytes: [406, 406, 406],
  statementRule:
    'statement_control == SHA256("proof-bound-statement-v1" || SHA256("proof-bound-anchor-v1" || anchor_preimage))',
  proofRule:
    'proof_digest == SHA256("proof-bound-proof-digest-v1" || statement_control || proof_carrier)',
  nonClaim:
    'This redeem model is not the private verifier method and not full BCH VM bytecode.'
};

const redeemBytecode = Buffer.from(JSON.stringify(redeemModel), 'utf8');
const redeemHash = sha256(redeemBytecode).toString('hex');

const checks = [];

checks.push(check(
  'p2s_redeem_bytecode_hash_matches_lock',
  redeemHash === p2sReview.p2sModel.redeemBytecodeSha256Hex,
  {
    expectedHex: p2sReview.p2sModel.redeemBytecodeSha256Hex,
    observedHex: redeemHash
  }
));

checks.push(check(
  'anchor_preimage_size',
  anchorPreimage.length === 88,
  { expectedBytes: 88, observedBytes: anchorPreimage.length }
));

checks.push(check(
  'statement_control_size',
  statementControl.length === 32,
  { expectedBytes: 32, observedBytes: statementControl.length }
));

for (const [index, chunk] of proofChunks.entries()) {
  checks.push(check(
    `proof_chunk_${index}_size`,
    chunk.length === 406,
    { expectedBytes: 406, observedBytes: chunk.length }
  ));
}

const anchorDigest = sha256(
  Buffer.from('proof-bound-anchor-v1', 'utf8'),
  anchorPreimage
);

const expectedStatement = sha256(
  Buffer.from('proof-bound-statement-v1', 'utf8'),
  anchorDigest
);

checks.push(check(
  'statement_control_anchor_binding',
  expectedStatement.equals(statementControl),
  {
    expectedHex: expectedStatement.toString('hex'),
    observedHex: statementControl.toString('hex')
  }
));

const proofDigest = sha256(
  Buffer.from('proof-bound-proof-digest-v1', 'utf8'),
  statementControl,
  proofCarrier
);

checks.push(check(
  'proof_digest_binding',
  proofDigest.toString('hex') === artifact.derivedBindings.proofDigestHex,
  {
    expectedHex: artifact.derivedBindings.proofDigestHex,
    observedHex: proofDigest.toString('hex')
  }
));

const allChecksPass = checks.every((c) => c.passes);

const simulation = {
  generatedAt: new Date().toISOString(),
  mode: 'p2s-stub-onchain-verifier-simulation',
  simulatedVmResult: allChecksPass ? 'accept' : 'reject',
  allChecksPass,
  verifierBoundary: {
    modelsP2SHashCommitment: true,
    modelsPublicAnchorProofBinding: true,
    executesRealBchVm: false,
    verifiesRealZkp: false,
    disclosesPrivateMethod: false
  },
  p2s: {
    redeemBytecodeBytes: redeemBytecode.length,
    redeemBytecodeSha256Hex: redeemHash,
    p2sLockingBytecodeBytes: p2sReview.p2sModel.p2sLockingBytecodeBytes
  },
  checks,
  nonClaims: [
    'This is a P2S-style on-chain verifier simulation only.',
    'This does not execute the BCH VM.',
    'This is not the private prototype verifier method.',
    'This is not a final ZKP proof.',
    'This is not a live Chipnet transaction.'
  ]
};

fs.writeFileSync(outPath, `${JSON.stringify(simulation, null, 2)}\n`);

console.log(JSON.stringify({
  wrote: outPath,
  simulatedVmResult: simulation.simulatedVmResult,
  allChecksPass,
  redeemBytecodeBytes: redeemBytecode.length,
  p2sLockingBytecodeBytes: p2sReview.p2sModel.p2sLockingBytecodeBytes
}, null, 2));

process.exit(allChecksPass ? 0 : 1);
