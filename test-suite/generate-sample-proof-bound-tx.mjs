#!/usr/bin/env node

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const generatedPath =
  process.argv[2] ?? 'test-suite/generated/proof-bound-anchor-spend-generated.json';

const outDir = 'examples';
fs.mkdirSync(outDir, { recursive: true });

const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));

const hexToBytes = (hex) => Buffer.from(hex, 'hex');

const u32le = (value) => {
  const out = Buffer.alloc(4);
  out.writeUInt32LE(value >>> 0, 0);
  return out;
};

const u64le = (value) => {
  const out = Buffer.alloc(8);
  out.writeBigUInt64LE(BigInt(value), 0);
  return out;
};

const varint = (value) => {
  if (value < 0xfd) return Buffer.from([value]);
  if (value <= 0xffff) {
    const out = Buffer.alloc(3);
    out[0] = 0xfd;
    out.writeUInt16LE(value, 1);
    return out;
  }
  const out = Buffer.alloc(5);
  out[0] = 0xfe;
  out.writeUInt32LE(value, 1);
  return out;
};

const pushData = (buf) => {
  if (buf.length <= 75) {
    return Buffer.concat([Buffer.from([buf.length]), buf]);
  }
  if (buf.length <= 0xff) {
    return Buffer.concat([Buffer.from([0x4c, buf.length]), buf]);
  }
  if (buf.length <= 0xffff) {
    const len = Buffer.alloc(2);
    len.writeUInt16LE(buf.length, 0);
    return Buffer.concat([Buffer.from([0x4d]), len, buf]);
  }
  throw new Error(`push too large for this demo: ${buf.length}`);
};

const sha256d = (buf) =>
  crypto.createHash('sha256').update(
    crypto.createHash('sha256').update(buf).digest()
  ).digest();

const report = readJson(generatedPath);

const stackItems = report.unlockingStack.map((item) => ({
  name: item.name,
  bytes: hexToBytes(item.hex),
}));

const unlockingBytecode = Buffer.concat(stackItems.map((item) => pushData(item.bytes)));

const dummyPrevoutTxid = Buffer.from('33'.repeat(32), 'hex');
const dummyPrevoutIndex = u32le(0);
const sequence = Buffer.from('ffffffff', 'hex');

const input = Buffer.concat([
  Buffer.from(dummyPrevoutTxid).reverse(),
  dummyPrevoutIndex,
  varint(unlockingBytecode.length),
  unlockingBytecode,
  sequence,
]);

// Anyone-can-spend-style output placeholder for serialization review only:
// value: 1000 sats
// locking bytecode: OP_TRUE
const outputValue = u64le(1000n);
const outputLockingBytecode = Buffer.from([0x51]);
const output = Buffer.concat([
  outputValue,
  varint(outputLockingBytecode.length),
  outputLockingBytecode,
]);

const tx = Buffer.concat([
  u32le(2),             // version
  varint(1),            // input count
  input,
  varint(1),            // output count
  output,
  u32le(0),             // locktime
]);

const txHex = tx.toString('hex');
const txidHex = Buffer.from(sha256d(tx)).reverse().toString('hex');

const review = {
  generatedAt: new Date().toISOString(),
  mode: 'sample-proof-bound-transaction-fixture',
  broadcastReady: false,
  reasonNotBroadcastReady:
    'The transaction spends a dummy prevout and uses a placeholder output. It demonstrates serialization and proof inclusion only.',
  sourceProofArtifact: generatedPath,
  tx: {
    version: 2,
    inputCount: 1,
    outputCount: 1,
    bytes: tx.length,
    txidIfSerializedHex: txidHex,
    hex: txHex,
  },
  proofInclusion: {
    location: 'input[0].unlockingBytecode',
    unlockingBytecodeBytes: unlockingBytecode.length,
    stackItems: stackItems.map((item) => ({
      name: item.name,
      bytes: item.bytes.length,
      pushOpcode:
        item.bytes.length <= 75
          ? 'direct-push'
          : item.bytes.length <= 255
            ? 'OP_PUSHDATA1'
            : 'OP_PUSHDATA2',
      sha256Hex: crypto.createHash('sha256').update(item.bytes).digest('hex'),
    })),
  },
  sizing: {
    anchorPreimageBytes: report.spendTemplateSizing.anchorPreimageBytes,
    statementControlBytes: report.spendTemplateSizing.statementControlBytes,
    proofCarrierBytes: report.spendTemplateSizing.proofCarrierBytes,
    unlockingPushPayloadBytes: report.spendTemplateSizing.unlockingPushPayloadBytes,
    unlockingBytecodeBytes: unlockingBytecode.length,
    transactionBytes: tx.length,
  },
  broadcastRequirements: [
    'replace dummy prevout with a real UTXO locked by the proof-bound covenant',
    'use the actual covenant locking bytecode for that UTXO',
    'ensure the covenant validates the anchor digest, statement/control value, proof digest, and proof chunk sizes',
    'set real outputs and fee policy',
    'broadcast only after independent review'
  ],
  nonClaims: [
    'This is not a live Chipnet transaction.',
    'This is not signed transaction hex for spendable funds.',
    'This does not disclose the private prototype method.',
    'This does not prove final ZKP or PQ-STARK security.',
    'This is a serialization fixture showing how the proof carrier is included in a spend input.'
  ]
};

const reviewPath = path.join(outDir, 'sample-proof-bound-transaction-review.json');
const txPath = path.join(outDir, 'sample-proof-bound-transaction.hex');

fs.writeFileSync(reviewPath, `${JSON.stringify(review, null, 2)}\n`);
fs.writeFileSync(txPath, `${txHex}\n`);

console.log(JSON.stringify({
  wroteReview: reviewPath,
  wroteHex: txPath,
  broadcastReady: review.broadcastReady,
  transactionBytes: tx.length,
  unlockingBytecodeBytes: unlockingBytecode.length,
  stackItems: review.proofInclusion.stackItems.map(({ name, bytes, pushOpcode }) => ({
    name,
    bytes,
    pushOpcode,
  })),
}, null, 2));
