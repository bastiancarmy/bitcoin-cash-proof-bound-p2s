#!/usr/bin/env node

import crypto from 'node:crypto';
import fs from 'node:fs';

const artifactPath =
  process.argv[2] ?? 'test-suite/generated/proof-bound-anchor-spend-generated.json';

const p2sReviewPath =
  process.argv[3] ?? 'examples/p2s-proof-bound-spend-review.json';

const outPath =
  process.argv[4] ?? 'examples/unsigned-p2s-signing-plan.json';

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
const p2sReview = JSON.parse(fs.readFileSync(p2sReviewPath, 'utf8'));

const anchorPreimage = getStackItem(artifact, 'anchor_preimage');
const statementControl = getStackItem(artifact, 'statement_control');
const proofChunks = [0, 1, 2].map((index) =>
  getStackItem(artifact, `proof_chunk_${index}`)
);

// Recreate the same public redeem model used by generate-p2s-proof-bound-demo.mjs.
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

if (redeemHash !== p2sReview.p2sModel.redeemBytecodeSha256Hex) {
  throw new Error('redeem bytecode hash mismatch with P2S review artifact');
}

// Public placeholders only. These are not real signatures or spendable keys.
const signaturePlaceholder = Buffer.alloc(65, 0x51); // 64-byte signature + 1-byte sighash-style marker placeholder
const publicKeyPlaceholder = Buffer.from(
  '02' + '77'.repeat(32),
  'hex'
);

const unsignedUnlockingStack = [
  {
    name: 'signature_placeholder',
    role: 'to-be-signed',
    bytes: signaturePlaceholder,
    signed: false,
    note: 'Placeholder only. Replace with a real signature produced outside this public demo.'
  },
  {
    name: 'public_key_placeholder',
    role: 'public-key-placeholder',
    bytes: publicKeyPlaceholder,
    signed: false,
    note: 'Placeholder only. This is not a real spend key.'
  },
  {
    name: 'redeem_bytecode',
    role: 'p2s-redeem-bytecode',
    bytes: redeemBytecode
  },
  {
    name: 'anchor_preimage',
    role: 'public-anchor',
    bytes: anchorPreimage
  },
  {
    name: 'statement_control',
    role: 'proof-binding-statement',
    bytes: statementControl
  },
  ...proofChunks.map((chunk, index) => ({
    name: `proof_chunk_${index}`,
    role: 'proof-carrier',
    bytes: chunk
  }))
];

const unsignedUnlockingBytecode = Buffer.concat(
  unsignedUnlockingStack.map((item) => pushData(item.bytes))
);

const dummyPrevoutTxid = Buffer.from('55'.repeat(32), 'hex');
const dummyPrevoutIndex = u32le(0);
const sequence = Buffer.from('ffffffff', 'hex');

const input = Buffer.concat([
  Buffer.from(dummyPrevoutTxid).reverse(),
  dummyPrevoutIndex,
  varint(unsignedUnlockingBytecode.length),
  unsignedUnlockingBytecode,
  sequence,
]);

const output = Buffer.concat([
  u64le(1000n),
  varint(1),
  Buffer.from([0x51])
]);

const unsignedTx = Buffer.concat([
  u32le(2),
  varint(1),
  input,
  varint(1),
  output,
  u32le(0)
]);

const signingPlan = {
  generatedAt: new Date().toISOString(),
  mode: 'unsigned-p2s-proof-bound-signing-plan',
  broadcastReady: false,
  signed: false,
  sourceProofArtifact: artifactPath,
  sourceP2sReviewArtifact: p2sReviewPath,
  purpose:
    'Demonstrate what a P2S proof-bound transaction would look like before private-key signing.',
  p2s: {
    redeemBytecodeBytes: redeemBytecode.length,
    redeemBytecodeSha256Hex: redeemHash,
    p2sLockingBytecodeBytes: p2sReview.p2sModel.p2sLockingBytecodeBytes
  },
  unsignedTransactionFixture: {
    bytes: unsignedTx.length,
    hexPath: 'examples/unsigned-p2s-proof-bound-transaction.hex',
    broadcastReady: false,
    reasonNotBroadcastReady:
      'Uses dummy prevout, placeholder output, placeholder signature, and placeholder public key.'
  },
  signingRequirements: {
    requiredSigner: 'owner/spender private key',
    privateKeyIncluded: false,
    signatureIncluded: false,
    signaturePlaceholderBytes: signaturePlaceholder.length,
    publicKeyPlaceholderBytes: publicKeyPlaceholder.length,
    sighashPreimageMode:
      'not modeled; a real implementation must compute the BCH signing serialization for the actual UTXO and covenant bytecode',
    stepsToMakeReal: [
      'replace dummy prevout with a real UTXO locked by the P2S proof-bound covenant',
      'replace placeholder public key with the signer public key expected by the redeem bytecode',
      'compute the actual BCH signature preimage for input 0',
      'sign externally with the private key',
      'replace signature_placeholder with the real signature plus sighash byte',
      'review fee/output policy before broadcast'
    ]
  },
  unlockingStack: unsignedUnlockingStack.map((item) => ({
    name: item.name,
    role: item.role,
    bytes: item.bytes.length,
    pushOpcode:
      item.bytes.length <= 75
        ? 'direct-push'
        : item.bytes.length <= 255
          ? 'OP_PUSHDATA1'
          : 'OP_PUSHDATA2',
    sha256Hex: sha256(item.bytes).toString('hex'),
    signed: item.signed ?? undefined,
    note: item.note ?? undefined
  })),
  sizing: {
    unsignedUnlockingBytecodeBytes: unsignedUnlockingBytecode.length,
    signaturePlaceholderBytes: signaturePlaceholder.length,
    publicKeyPlaceholderBytes: publicKeyPlaceholder.length,
    redeemBytecodeBytes: redeemBytecode.length,
    anchorPreimageBytes: anchorPreimage.length,
    statementControlBytes: statementControl.length,
    proofCarrierBytes: proofChunks.reduce((sum, chunk) => sum + chunk.length, 0),
    transactionBytesWithPlaceholders: unsignedTx.length
  },
  nonClaims: [
    'This is not a signed transaction.',
    'This is not broadcast-ready.',
    'This does not include a private key.',
    'This does not include a real signature.',
    'This does not disclose the private prototype method.',
    'This does not publish a live Chipnet transaction.'
  ]
};

fs.writeFileSync(
  'examples/unsigned-p2s-proof-bound-transaction.hex',
  `${unsignedTx.toString('hex')}\n`
);
fs.writeFileSync(outPath, `${JSON.stringify(signingPlan, null, 2)}\n`);

console.log(JSON.stringify({
  wrotePlan: outPath,
  wroteUnsignedHex: 'examples/unsigned-p2s-proof-bound-transaction.hex',
  broadcastReady: false,
  signed: false,
  transactionBytesWithPlaceholders: unsignedTx.length,
  unsignedUnlockingBytecodeBytes: unsignedUnlockingBytecode.length,
  stackItems: signingPlan.unlockingStack.map(({ name, bytes, pushOpcode, signed }) => ({
    name,
    bytes,
    pushOpcode,
    signed
  }))
}, null, 2));
