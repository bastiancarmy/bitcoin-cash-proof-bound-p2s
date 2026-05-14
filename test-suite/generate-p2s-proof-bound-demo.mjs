#!/usr/bin/env node

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const artifactPath =
  process.argv[2] ?? 'test-suite/generated/proof-bound-anchor-spend-generated.json';

const outDir = 'examples';
fs.mkdirSync(outDir, { recursive: true });

const sha256 = (...parts) => {
  const h = crypto.createHash('sha256');
  for (const part of parts) h.update(part);
  return h.digest();
};

const sha256d = (buf) =>
  sha256(sha256(buf));

const hexToBytes = (hex, label) => {
  if (typeof hex !== 'string' || !/^[0-9a-fA-F]*$/.test(hex) || hex.length % 2 !== 0) {
    throw new Error(`${label}: invalid hex`);
  }
  return Buffer.from(hex, 'hex');
};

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

const getStackItem = (artifact, name) => {
  const item = artifact.unlockingStack.find((entry) => entry.name === name);
  if (!item) throw new Error(`missing unlocking stack item: ${name}`);
  return hexToBytes(item.hex, name);
};

const artifact = JSON.parse(fs.readFileSync(artifactPath, 'utf8'));

const anchorPreimage = getStackItem(artifact, 'anchor_preimage');
const statementControl = getStackItem(artifact, 'statement_control');
const proofChunks = [0, 1, 2].map((index) =>
  getStackItem(artifact, `proof_chunk_${index}`)
);
const proofCarrier = Buffer.concat(proofChunks);

/**
 * Public redeem bytecode skeleton.
 *
 * This bytecode is intentionally a compact public model, not the private
 * prototype verifier. It commits to a verifier label and expected static sizes.
 *
 * In a real BCH P2S covenant, this would be the revealed redeem bytecode whose
 * hash matches the P2S locking output. The unlocking bytecode provides the
 * redeem bytecode plus the proof-bound stack.
 */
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
const redeemBytecodeHash = sha256(redeemBytecode);

// P2S-style locking model: OP_HASH256/OP_SHA256-style commitment is not executed
// here; the simulator checks SHA256(redeemBytecode) equals this committed hash.
const p2sLockingBytecode = Buffer.concat([
  Buffer.from([0xaa]), // OP_HASH256 placeholder marker for public demo readability
  pushData(redeemBytecodeHash),
  Buffer.from([0x87]), // OP_EQUAL placeholder marker
]);

// Spend stack convention for this public demo:
//   redeem_bytecode
//   anchor_preimage
//   statement_control
//   proof_chunk_0
//   proof_chunk_1
//   proof_chunk_2
const unlockingStack = [
  { name: 'redeem_bytecode', bytes: redeemBytecode },
  { name: 'anchor_preimage', bytes: anchorPreimage },
  { name: 'statement_control', bytes: statementControl },
  ...proofChunks.map((chunk, index) => ({
    name: `proof_chunk_${index}`,
    bytes: chunk,
  })),
];

const unlockingBytecode = Buffer.concat(unlockingStack.map((item) => pushData(item.bytes)));

const dummyPrevoutTxid = Buffer.from('44'.repeat(32), 'hex');
const dummyPrevoutIndex = u32le(0);
const sequence = Buffer.from('ffffffff', 'hex');

const input = Buffer.concat([
  Buffer.from(dummyPrevoutTxid).reverse(),
  dummyPrevoutIndex,
  varint(unlockingBytecode.length),
  unlockingBytecode,
  sequence,
]);

const output = Buffer.concat([
  u64le(1000n),
  varint(1),
  Buffer.from([0x51]), // placeholder OP_TRUE output
]);

const tx = Buffer.concat([
  u32le(2),
  varint(1),
  input,
  varint(1),
  output,
  u32le(0),
]);

const proofDigest = sha256(
  Buffer.from('proof-bound-proof-digest-v1', 'utf8'),
  statementControl,
  proofCarrier
);

const p2sReview = {
  generatedAt: new Date().toISOString(),
  mode: 'p2s-proof-bound-public-anchor-demo',
  broadcastReady: false,
  sourceProofArtifact: artifactPath,
  p2sModel: {
    redeemBytecodeBytes: redeemBytecode.length,
    redeemBytecodeSha256Hex: redeemBytecodeHash.toString('hex'),
    p2sLockingBytecodeBytes: p2sLockingBytecode.length,
    p2sLockingBytecodeHex: p2sLockingBytecode.toString('hex'),
    note:
      'This is a public P2S-style script-hash commitment model. It is not a live locking script from the private prototype.'
  },
  spendTxFixture: {
    bytes: tx.length,
    txidIfSerializedHex: Buffer.from(sha256d(tx)).reverse().toString('hex'),
    hexPath: 'examples/p2s-proof-bound-spend-fixture.hex',
    broadcastReady: false,
    reasonNotBroadcastReady:
      'Spends a dummy prevout and uses a placeholder output. Demonstrates P2S-style proof inclusion only.'
  },
  unlockingBytecode: {
    bytes: unlockingBytecode.length,
    stackItems: unlockingStack.map((item) => ({
      name: item.name,
      bytes: item.bytes.length,
      sha256Hex: sha256(item.bytes).toString('hex'),
      pushOpcode:
        item.bytes.length <= 75
          ? 'direct-push'
          : item.bytes.length <= 255
            ? 'OP_PUSHDATA1'
            : 'OP_PUSHDATA2'
    }))
  },
  bindingModel: {
    anchorDigestHex: artifact.derivedBindings.anchorDigestHex,
    statementControlHex: statementControl.toString('hex'),
    proofDigestHex: proofDigest.toString('hex')
  },
  nonClaims: [
    'This is a public P2S-style simulator only.',
    'This is not a live Chipnet transaction.',
    'This is not signed transaction hex for spendable funds.',
    'This is not the private prototype verifier.',
    'This is not a final ZKP proof.',
    'This is not a PQ-STARK proof-size measurement.'
  ]
};

fs.writeFileSync('examples/p2s-proof-bound-spend-fixture.hex', `${tx.toString('hex')}\n`);
fs.writeFileSync(
  'examples/p2s-proof-bound-spend-review.json',
  `${JSON.stringify(p2sReview, null, 2)}\n`
);

console.log(JSON.stringify({
  wroteHex: 'examples/p2s-proof-bound-spend-fixture.hex',
  wroteReview: 'examples/p2s-proof-bound-spend-review.json',
  broadcastReady: false,
  redeemBytecodeBytes: redeemBytecode.length,
  p2sLockingBytecodeBytes: p2sLockingBytecode.length,
  unlockingBytecodeBytes: unlockingBytecode.length,
  transactionBytes: tx.length,
  stackItems: p2sReview.unlockingBytecode.stackItems.map(({ name, bytes, pushOpcode }) => ({
    name,
    bytes,
    pushOpcode
  }))
}, null, 2));
