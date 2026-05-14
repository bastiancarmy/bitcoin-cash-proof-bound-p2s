#!/usr/bin/env node

import crypto from 'node:crypto';
import fs from 'node:fs';

const signingPlanPath =
  process.argv[2] ?? 'examples/unsigned-p2s-signing-plan.json';

const txHexPath =
  process.argv[3] ?? 'examples/unsigned-p2s-proof-bound-transaction.hex';

const outPath =
  process.argv[4] ?? 'examples/unsigned-p2s-proof-bound-transaction.json';

const signingPlan = JSON.parse(fs.readFileSync(signingPlanPath, 'utf8'));
const txHex = fs.readFileSync(txHexPath, 'utf8').trim();

const txBytes = Buffer.from(txHex, 'hex');

const sha256d = (buf) =>
  crypto.createHash('sha256').update(
    crypto.createHash('sha256').update(buf).digest()
  ).digest();

const txidHex = Buffer.from(sha256d(txBytes)).reverse().toString('hex');

const readVarint = (buf, offset) => {
  const first = buf[offset];
  if (first === undefined) throw new Error('unexpected end while reading varint');

  if (first < 0xfd) return { value: first, next: offset + 1 };

  if (first === 0xfd) {
    return { value: buf.readUInt16LE(offset + 1), next: offset + 3 };
  }

  if (first === 0xfe) {
    return { value: buf.readUInt32LE(offset + 1), next: offset + 5 };
  }

  const value = buf.readBigUInt64LE(offset + 1);
  if (value > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new Error('varint too large for this demo parser');
  }

  return { value: Number(value), next: offset + 9 };
};

const parsePushes = (script) => {
  const pushes = [];
  let i = 0;

  while (i < script.length) {
    const opcodeOffset = i;
    const op = script[i++];

    let pushOpcode;
    let length;

    if (op >= 1 && op <= 75) {
      pushOpcode = 'direct-push';
      length = op;
    } else if (op === 0x4c) {
      pushOpcode = 'OP_PUSHDATA1';
      length = script[i++];
    } else if (op === 0x4d) {
      pushOpcode = 'OP_PUSHDATA2';
      length = script.readUInt16LE(i);
      i += 2;
    } else if (op === 0x4e) {
      pushOpcode = 'OP_PUSHDATA4';
      length = script.readUInt32LE(i);
      i += 4;
    } else {
      pushes.push({
        index: pushes.length,
        kind: 'opcode',
        opcode: `0x${op.toString(16).padStart(2, '0')}`,
        opcodeOffset
      });
      continue;
    }

    const data = script.subarray(i, i + length);
    if (data.length !== length) {
      throw new Error(`truncated push at offset ${opcodeOffset}`);
    }

    pushes.push({
      index: pushes.length,
      kind: 'push',
      pushOpcode,
      opcodeOffset,
      bytes: data.length,
      sha256Hex: crypto.createHash('sha256').update(data).digest('hex'),
      hexPreview: {
        prefix: data.subarray(0, 16).toString('hex'),
        suffix: data.subarray(Math.max(0, data.length - 16)).toString('hex')
      }
    });

    i += length;
  }

  return pushes;
};

let offset = 0;

const version = txBytes.readUInt32LE(offset);
offset += 4;

const inputCountVar = readVarint(txBytes, offset);
offset = inputCountVar.next;

const inputs = [];
for (let index = 0; index < inputCountVar.value; index += 1) {
  const prevoutTxidHex = Buffer.from(txBytes.subarray(offset, offset + 32))
    .reverse()
    .toString('hex');
  offset += 32;

  const prevoutIndex = txBytes.readUInt32LE(offset);
  offset += 4;

  const scriptLen = readVarint(txBytes, offset);
  offset = scriptLen.next;

  const unlockingBytecode = txBytes.subarray(offset, offset + scriptLen.value);
  offset += scriptLen.value;

  const sequence = txBytes.readUInt32LE(offset);
  offset += 4;

  inputs.push({
    index,
    prevout: {
      txidHex: prevoutTxidHex,
      vout: prevoutIndex,
      note: 'dummy prevout in this public fixture'
    },
    unlockingBytecode: {
      bytes: unlockingBytecode.length,
      hexPath: txHexPath,
      stackItems: parsePushes(unlockingBytecode).map((push, pushIndex) => {
        const planItem = signingPlan.unlockingStack?.[pushIndex];

        return {
          ...push,
          name: planItem?.name,
          role: planItem?.role,
          signed: planItem?.signed,
          note: planItem?.note
        };
      })
    },
    sequence
  });
}

const outputCountVar = readVarint(txBytes, offset);
offset = outputCountVar.next;

const outputs = [];
for (let index = 0; index < outputCountVar.value; index += 1) {
  const valueSats = txBytes.readBigUInt64LE(offset).toString();
  offset += 8;

  const scriptLen = readVarint(txBytes, offset);
  offset = scriptLen.next;

  const lockingBytecode = txBytes.subarray(offset, offset + scriptLen.value);
  offset += scriptLen.value;

  outputs.push({
    index,
    valueSats,
    lockingBytecode: {
      bytes: lockingBytecode.length,
      hex: lockingBytecode.toString('hex'),
      note: lockingBytecode.equals(Buffer.from([0x51]))
        ? 'placeholder OP_TRUE output'
        : 'unclassified output'
    }
  });
}

const locktime = txBytes.readUInt32LE(offset);
offset += 4;

if (offset !== txBytes.length) {
  throw new Error(`parser ended at ${offset}, tx length is ${txBytes.length}`);
}

const bchTxJson = {
  generatedAt: new Date().toISOString(),
  mode: 'unsigned-p2s-proof-bound-bch-transaction-json',
  broadcastReady: false,
  signed: false,
  txidIfSerializedHex: txidHex,
  bytes: txBytes.length,
  hexPath: txHexPath,

  transaction: {
    version,
    inputs,
    outputs,
    locktime
  },

  p2sProofBoundPlan: {
    redeemBytecodeSha256Hex: signingPlan.p2s?.redeemBytecodeSha256Hex,
    redeemBytecodeBytes: signingPlan.p2s?.redeemBytecodeBytes,
    p2sLockingBytecodeBytes: signingPlan.p2s?.p2sLockingBytecodeBytes,
    unsignedUnlockingBytecodeBytes:
      signingPlan.sizing?.unsignedUnlockingBytecodeBytes,
    proofCarrierBytes: signingPlan.sizing?.proofCarrierBytes,
    transactionBytesWithPlaceholders:
      signingPlan.sizing?.transactionBytesWithPlaceholders
  },

  signingStatus: {
    privateKeyIncluded: false,
    signatureIncluded: false,
    signaturePlaceholderBytes:
      signingPlan.signingRequirements?.signaturePlaceholderBytes,
    publicKeyPlaceholderBytes:
      signingPlan.signingRequirements?.publicKeyPlaceholderBytes,
    requiredSigner: signingPlan.signingRequirements?.requiredSigner,
    stepsToMakeReal: signingPlan.signingRequirements?.stepsToMakeReal
  },

  nonClaims: [
    'This JSON describes an unsigned fixture transaction.',
    'This is not a signed transaction.',
    'This is not broadcast-ready.',
    'This does not include a private key.',
    'This does not include a real signature.',
    'This does not publish a live Chipnet transaction.',
    'This does not disclose the private prototype method.'
  ]
};

fs.writeFileSync(outPath, `${JSON.stringify(bchTxJson, null, 2)}\n`);

console.log(JSON.stringify({
  wrote: outPath,
  txidIfSerializedHex: txidHex,
  bytes: txBytes.length,
  inputCount: inputs.length,
  outputCount: outputs.length,
  unlockingBytecodeBytes: inputs[0]?.unlockingBytecode?.bytes,
  stackItems: inputs[0]?.unlockingBytecode?.stackItems?.map((item) => ({
    index: item.index,
    name: item.name,
    role: item.role,
    bytes: item.bytes,
    pushOpcode: item.pushOpcode,
    signed: item.signed
  }))
}, null, 2));
