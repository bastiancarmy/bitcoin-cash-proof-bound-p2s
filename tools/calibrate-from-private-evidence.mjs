#!/usr/bin/env node

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const privateRepo = process.argv[2];
const outPath = process.argv[3] ?? 'examples/private-calibration/proof-bound-chipnet-sizing-simulation.json';

if (!privateRepo) {
  console.error('usage: node tools/calibrate-from-private-evidence.mjs <private-confidential-transactions-repo> [out.json]');
  process.exit(1);
}

const evidenceDir =
  process.env.PRIVATE_EVIDENCE_DIR ??
  'docs-internal/evidence/confidential-tx-attempts-v1';

const sourceHexRel = process.env.PRIVATE_SOURCE_TX_HEX;
const continuationHexRel = process.env.PRIVATE_CONTINUATION_TX_HEX;

if (!sourceHexRel || !continuationHexRel) {
  console.error('missing PRIVATE_SOURCE_TX_HEX or PRIVATE_CONTINUATION_TX_HEX');
  console.error('');
  console.error('Example:');
  console.error('  PRIVATE_SOURCE_TX_HEX="$PRIVATE_EVIDENCE_DIR/<source>.signed-tx.hex" \\');
  console.error('  PRIVATE_CONTINUATION_TX_HEX="$PRIVATE_EVIDENCE_DIR/<continuation>.signed-tx.hex" \\');
  console.error('  yarn demo:calibrate-private');
  process.exit(1);
}

const readMaybe = (rel) => {
  const p = path.isAbsolute(rel) ? rel : path.join(privateRepo, rel);
  if (!fs.existsSync(p)) return undefined;
  return fs.readFileSync(p, 'utf8').trim();
};

const sha256Hex = (bytes) => crypto.createHash('sha256').update(bytes).digest('hex');

const hexBytes = (hex) => {
  const clean = hex.replace(/\s+/g, '');
  if (!/^[0-9a-fA-F]*$/.test(clean) || clean.length % 2 !== 0) {
    throw new Error('invalid hex');
  }
  return Buffer.from(clean, 'hex');
};

const readVarint = (buf, offset) => {
  const first = buf[offset];
  if (first === undefined) throw new Error('unexpected end while reading varint');
  if (first < 0xfd) return { value: first, next: offset + 1 };
  if (first === 0xfd) return { value: buf.readUInt16LE(offset + 1), next: offset + 3 };
  if (first === 0xfe) return { value: buf.readUInt32LE(offset + 1), next: offset + 5 };
  const v = buf.readBigUInt64LE(offset + 1);
  if (v > BigInt(Number.MAX_SAFE_INTEGER)) throw new Error('varint too large');
  return { value: Number(v), next: offset + 9 };
};

const parsePushes = (script) => {
  const pushes = [];
  let i = 0;
  while (i < script.length) {
    const op = script[i++];
    if (op === undefined) break;

    let len;
    let pushOpcode;
    if (op >= 1 && op <= 75) {
      len = op;
      pushOpcode = 'direct-push';
    } else if (op === 0x4c) {
      len = script[i++];
      pushOpcode = 'OP_PUSHDATA1';
    } else if (op === 0x4d) {
      len = script.readUInt16LE(i);
      i += 2;
      pushOpcode = 'OP_PUSHDATA2';
    } else if (op === 0x4e) {
      len = script.readUInt32LE(i);
      i += 4;
      pushOpcode = 'OP_PUSHDATA4';
    } else {
      pushes.push({ kind: 'opcode', opcode: op });
      continue;
    }

    const data = script.subarray(i, i + len);
    if (data.length !== len) throw new Error('truncated push');
    pushes.push({
      kind: 'push',
      lengthBytes: len,
      pushOpcode,
      sha256Hex: sha256Hex(data),
      prefixHex: data.subarray(0, 16).toString('hex')
    });
    i += len;
  }
  return pushes;
};

const parseTx = (hex) => {
  const tx = hexBytes(hex);
  let o = 0;
  const version = tx.readUInt32LE(o); o += 4;

  const vinVar = readVarint(tx, o); o = vinVar.next;
  const inputs = [];
  for (let i = 0; i < vinVar.value; i++) {
    const prevoutTxidHex = Buffer.from(tx.subarray(o, o + 32)).reverse().toString('hex'); o += 32;
    const vout = tx.readUInt32LE(o); o += 4;
    const scriptLen = readVarint(tx, o); o = scriptLen.next;
    const unlocking = tx.subarray(o, o + scriptLen.value); o += scriptLen.value;
    const sequence = tx.readUInt32LE(o); o += 4;
    inputs.push({
      index: i,
      prevoutTxidHex,
      vout,
      unlockingBytecodeBytes: unlocking.length,
      unlockingPushes: parsePushes(unlocking)
    });
  }

  const voutVar = readVarint(tx, o); o = voutVar.next;
  const outputs = [];
  for (let i = 0; i < voutVar.value; i++) {
    const valueSats = tx.readBigUInt64LE(o).toString(); o += 8;
    const scriptLen = readVarint(tx, o); o = scriptLen.next;
    const locking = tx.subarray(o, o + scriptLen.value); o += scriptLen.value;
    outputs.push({
      index: i,
      valueSats,
      rawLockingBytecodeBytes: locking.length,
      rawLockingBytecodePrefixHex: locking.subarray(0, 16).toString('hex'),
      rawLockingBytecodeSuffixHex: locking.subarray(Math.max(0, locking.length - 16)).toString('hex')
    });
  }

  const locktime = tx.readUInt32LE(o); o += 4;
  if (o !== tx.length) throw new Error(`parse ended at ${o}, tx length ${tx.length}`);

  const txidHex = Buffer.from(
    crypto.createHash('sha256').update(
      crypto.createHash('sha256').update(tx).digest()
    ).digest()
  ).reverse().toString('hex');

  return {
    txidHex,
    txBytes: tx.length,
    version,
    inputCount: inputs.length,
    outputCount: outputs.length,
    inputs,
    outputs,
    locktime
  };
};

const sourceHex = readMaybe(sourceHexRel);
const continuationHex = readMaybe(continuationHexRel);

const parsed = {};
if (sourceHex) parsed.sourceTx = parseTx(sourceHex);
if (continuationHex) parsed.continuationTx = parseTx(continuationHex);

const continuationPushLengths =
  parsed.continuationTx?.inputs?.[0]?.unlockingPushes
    ?.filter((p) => p.kind === 'push')
    ?.map((p) => p.lengthBytes) ?? [];

const proofCarrierBytes =
  continuationPushLengths.length >= 4
    ? continuationPushLengths.slice(1).reduce((sum, n) => sum + n, 0)
    : undefined;

const statementControlBytes =
  continuationPushLengths.length >= 1 ? continuationPushLengths[0] : undefined;

const sourceOutputs = parsed.sourceTx?.outputs ?? [];
const planeAOutput = sourceOutputs[0];
const planeBOutputs = sourceOutputs.slice(1);

const valueFlow =
  parsed.continuationTx && planeAOutput
    ? {
        continuationInputValueSats: planeAOutput.valueSats,
        continuationOutputTotalSats: parsed.continuationTx.outputs
          .reduce((sum, o) => sum + BigInt(o.valueSats), 0n)
          .toString(),
        continuationFeeSats: (
          BigInt(planeAOutput.valueSats) -
          parsed.continuationTx.outputs.reduce((sum, o) => sum + BigInt(o.valueSats), 0n)
        ).toString(),
        continuationFeeRateSatsPerByte: Number(
          (
            Number(BigInt(planeAOutput.valueSats) -
              parsed.continuationTx.outputs.reduce((sum, o) => sum + BigInt(o.valueSats), 0n)) /
            parsed.continuationTx.txBytes
          ).toFixed(3)
        )
      }
    : undefined;

const publicSimulation = {
  generatedAt: new Date().toISOString(),
  mode: 'private-evidence-calibrated-public-sizing-simulation',
  privateRepoReadOnly: path.resolve(privateRepo),
  publishesRawTxHex: false,
  publishesActualPrivateMethod: false,

  observedShape: {
    sourceTxBytes: parsed.sourceTx?.txBytes,
    sourceInputCount: parsed.sourceTx?.inputCount,
    sourceOutputCount: parsed.sourceTx?.outputCount,
    sourcePlaneAOutputIndex: planeAOutput ? 0 : undefined,
    sourcePlaneBOutputCount: planeBOutputs.length || undefined,
    sourcePlaneBOutputScriptBytes:
      planeBOutputs.length ? planeBOutputs.map((o) => o.rawLockingBytecodeBytes) : undefined,

    continuationTxBytes: parsed.continuationTx?.txBytes,
    continuationInputCount: parsed.continuationTx?.inputCount,
    continuationOutputCount: parsed.continuationTx?.outputCount,
    continuationUnlockingBytecodeBytes: parsed.continuationTx?.inputs?.[0]?.unlockingBytecodeBytes,
    continuationPushLengths,
    statementControlBytes,
    proofCarrierBytes,
    p2sKernelLockBytesModeledFromPriorEvidence: 102
  },

  simulatedPublicTemplateMapping: {
    publicAnchorBoundDemoPayloadBytes: 1338,
    actualContinuationPayloadBytes:
      statementControlBytes !== undefined && proofCarrierBytes !== undefined
        ? statementControlBytes + proofCarrierBytes
        : undefined,
    actualContinuationUnlockingPushOverheadBytes:
      parsed.continuationTx?.inputs?.[0]?.unlockingBytecodeBytes !== undefined &&
      statementControlBytes !== undefined &&
      proofCarrierBytes !== undefined
        ? parsed.continuationTx.inputs[0].unlockingBytecodeBytes - statementControlBytes - proofCarrierBytes
        : undefined,
    note:
      'The public demo adds an 88-byte anchor_preimage to explain binding. The observed Chipnet continuation evidence used 32 + 3x406 proof pushes; other anchor/context binding was represented by the actual covenant/output context rather than this public toy anchor field.'
  },

  valueFlow,

  redactedAnchors: {
    sourceTxidSha256: parsed.sourceTx ? sha256Hex(Buffer.from(parsed.sourceTx.txidHex, 'hex')) : undefined,
    continuationTxidSha256: parsed.continuationTx ? sha256Hex(Buffer.from(parsed.continuationTx.txidHex, 'hex')) : undefined,
    note: 'This report intentionally hashes txids rather than publishing them.'
  },

  nonClaims: [
    'This is a local sizing simulation calibrated from private evidence.',
    'This public report does not publish raw transaction hex.',
    'This public report does not disclose the private prototype method.',
    'This does not verify a final ZKP proof.',
    'This does not measure a PQ-STARK proof size.',
    'This does not claim production privacy.'
  ]
};

fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, `${JSON.stringify(publicSimulation, null, 2)}\n`);

console.log(JSON.stringify({
  wrote: outPath,
  sourceTxBytes: publicSimulation.observedShape.sourceTxBytes,
  sourceOutputCount: publicSimulation.observedShape.sourceOutputCount,
  sourcePlaneBOutputCount: publicSimulation.observedShape.sourcePlaneBOutputCount,
  continuationTxBytes: publicSimulation.observedShape.continuationTxBytes,
  continuationUnlockingBytecodeBytes: publicSimulation.observedShape.continuationUnlockingBytecodeBytes,
  continuationPushLengths,
  statementControlBytes,
  proofCarrierBytes,
  valueFlow
}, null, 2));
