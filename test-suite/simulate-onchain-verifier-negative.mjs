#!/usr/bin/env node

import fs from 'node:fs';
import { spawnSync } from 'node:child_process';

const sourcePath =
  process.argv[2] ?? 'test-suite/generated/proof-bound-anchor-spend-generated.json';

const tamperedPath =
  process.argv[3] ?? 'test-suite/generated/proof-bound-anchor-spend-tampered.json';

const artifact = JSON.parse(fs.readFileSync(sourcePath, 'utf8'));

const target = artifact.unlockingStack.find((item) => item.name === 'proof_chunk_1');
if (!target) throw new Error('missing proof_chunk_1');

const firstByte = target.hex.slice(0, 2);
target.hex = `${firstByte === '00' ? '01' : '00'}${target.hex.slice(2)}`;

fs.writeFileSync(tamperedPath, `${JSON.stringify(artifact, null, 2)}\n`);

const result = spawnSync(
  process.execPath,
  [
    'test-suite/simulate-onchain-verifier.mjs',
    tamperedPath,
    'examples/onchain-verifier-negative-simulation.json'
  ],
  { stdio: 'pipe', encoding: 'utf8' }
);

if (result.status === 0) {
  console.error('negative verifier test failed: tampered proof was accepted');
  process.exit(1);
}

console.log(JSON.stringify({
  wroteTamperedArtifact: tamperedPath,
  wroteSimulation: 'examples/onchain-verifier-negative-simulation.json',
  expectedReject: true,
  verifierExitStatus: result.status,
}, null, 2));
