#!/usr/bin/env node

import crypto from 'node:crypto';
import fs from 'node:fs';

const artifactPath =
  process.argv[2] ?? 'test-suite/generated/stark-shaped-proof-bound-anchor-spend-generated.json';

const outPath =
  process.argv[3] ?? 'examples/stark-shaped-verifier-simulation.json';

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

const anchorPreimage = getStackItem(artifact, 'anchor_preimage');
const statementControl = getStackItem(artifact, 'statement_control');
const proofChunks = [0, 1, 2].map((index) =>
  getStackItem(artifact, `proof_chunk_${index}`)
);
const proofCarrier = Buffer.concat(proofChunks);

const transcript = artifact.starkShapedTranscript;

const traceCommitment = hexToBytes(transcript.traceCommitmentHex, 'traceCommitmentHex');
const compositionCommitment = hexToBytes(transcript.compositionCommitmentHex, 'compositionCommitmentHex');
const friRoot = hexToBytes(transcript.friRootHex, 'friRootHex');
const transcriptChallenge = hexToBytes(transcript.transcriptChallengeHex, 'transcriptChallengeHex');

const checks = [];

checks.push(check('artifact_declares_not_real_stark', artifact.implementsRealStark === false, {
  observed: artifact.implementsRealStark
}));

checks.push(check('anchor_preimage_size', anchorPreimage.length === 88, {
  expectedBytes: 88,
  observedBytes: anchorPreimage.length
}));

checks.push(check('statement_control_size', statementControl.length === 32, {
  expectedBytes: 32,
  observedBytes: statementControl.length
}));

for (const [index, chunk] of proofChunks.entries()) {
  checks.push(check(`proof_chunk_${index}_size`, chunk.length === 406, {
    expectedBytes: 406,
    observedBytes: chunk.length
  }));
}

const anchorDigest = sha256(
  Buffer.from('proof-bound-anchor-v1', 'utf8'),
  anchorPreimage
);

const expectedStatement = sha256(
  Buffer.from('proof-bound-stark-shaped-statement-v1', 'utf8'),
  anchorDigest
);

checks.push(check('statement_control_anchor_binding', expectedStatement.equals(statementControl), {
  expectedHex: expectedStatement.toString('hex'),
  observedHex: statementControl.toString('hex')
}));

checks.push(check('trace_commitment_shape', traceCommitment.length === 32, {
  expectedBytes: 32,
  observedBytes: traceCommitment.length
}));

checks.push(check('composition_commitment_shape', compositionCommitment.length === 32, {
  expectedBytes: 32,
  observedBytes: compositionCommitment.length
}));

checks.push(check('fri_root_shape', friRoot.length === 32, {
  expectedBytes: 32,
  observedBytes: friRoot.length
}));

const expectedChallenge = sha256(
  Buffer.from('toy-fiat-shamir-transcript-v1', 'utf8'),
  anchorDigest,
  statementControl,
  traceCommitment,
  compositionCommitment,
  friRoot
);

checks.push(check('toy_transcript_challenge_binding', expectedChallenge.equals(transcriptChallenge), {
  expectedHex: expectedChallenge.toString('hex'),
  observedHex: transcriptChallenge.toString('hex')
}));

const proofDigest = sha256(
  Buffer.from('proof-bound-stark-shaped-proof-digest-v1', 'utf8'),
  statementControl,
  traceCommitment,
  compositionCommitment,
  friRoot,
  transcriptChallenge,
  proofCarrier
);

checks.push(check('stark_shaped_proof_digest_binding', proofDigest.toString('hex') === artifact.derivedBindings.proofDigestHex, {
  expectedHex: artifact.derivedBindings.proofDigestHex,
  observedHex: proofDigest.toString('hex')
}));

const allChecksPass = checks.every((entry) => entry.passes);

const simulation = {
  generatedAt: new Date().toISOString(),
  mode: 'stark-shaped-stub-verifier-simulation',
  artifact: artifactPath,
  allChecksPass,
  simulatedVmResult: allChecksPass ? 'accept' : 'reject',
  implementsRealStark: false,
  verifiesRealStark: false,
  proofSystemBoundary: artifact.proofSystemBoundary,
  checks,
  nonClaims: [
    'This verifies a STARK-shaped toy transcript only.',
    'This does not verify a real STARK proof.',
    'This does not execute the BCH VM.',
    'This does not claim ZKP soundness.',
    'This does not claim zero-knowledge.',
    'This does not disclose the private prototype method.'
  ]
};

fs.writeFileSync(outPath, `${JSON.stringify(simulation, null, 2)}\n`);

console.log(JSON.stringify({
  wrote: outPath,
  simulatedVmResult: simulation.simulatedVmResult,
  allChecksPass,
  implementsRealStark: false,
  verifiesRealStark: false
}, null, 2));

process.exit(allChecksPass ? 0 : 1);
