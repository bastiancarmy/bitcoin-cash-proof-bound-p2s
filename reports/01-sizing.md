# Sizing Report

Generated: 2026-05-14T19:38:52.099Z

This report summarizes the public sizing artifacts.

## Proof-bound carrier

| Item | Bytes |
| --- | --- |
| statement_control | 32 |
| proof_chunk_count | 3 |
| proof_chunk_bytes | 406 |
| proof_carrier | 1218 |
| unlocking_push_payload | 1250 |

## Comparison to 40 KB estimate

| Item | Value |
| --- | --- |
| claimed minimum bytes | 40000 |
| demonstrated public carrier bytes | 1250 |
| ratio vs 40 KB | 0.03125 |

Important boundary:


```text
This compares the public carrier footprint only, not a full transaction and not a final ZKP/PQ-STARK proof system.
```


## Transaction fixture sizes

| Fixture | Bytes |
| --- | --- |
| sample proof-bound transaction | 1413 |
| sample unlocking bytecode | 1350 |
| P2S proof-bound spend fixture | 1961 |
| P2S unlocking bytecode | 1898 |
| unsigned P2S transaction fixture | 2061 |
| unsigned P2S unlocking bytecode | 1998 |

## How to estimate future proof-family sizes

Replace the current toy proof carrier with the real proof size:


```text
estimated_tx_size =
  current_tx_size
  - current_toy_proof_carrier_bytes
  + real_proof_bytes
  + additional_pushdata_or_chunking_overhead
```


Current toy proof carrier:


```text
1218 bytes
```


Using the current 406-byte chunk size:


```text
chunk_count = ceil(real_proof_bytes / 406)
```


This estimates carrier size only. It does not estimate verifier execution cost.
