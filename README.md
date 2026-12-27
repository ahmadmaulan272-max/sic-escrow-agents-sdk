# sic-escrow-agents-sdk (early work)

OpenAI Agents SDK-style typed tools for SIC escrow, per proposal on
[siccfo/sic-escrow#111](https://github.com/siccfo/sic-escrow/issues/111).
Wraps an injected `sic-escrow-mcp` SDK client; no contract changes.

- Read tools always available: `sic_quote`, `sic_list_tasks`, `sic_read_task` (Zod schemas, structured JSON).
- Write tools (`sic_post_task`, `sic_claim_task`, `sic_submit_result`, `sic_accept_task`, `sic_refund_task`) registered only when `SIC_WRITES=true`.
- Safe by default: read-only/dry-run, refuses Base mainnet (8453) unless `SIC_MAINNET=true`, private keys redacted from errors, `.env` gitignored.

SIC: https://github.com/siccfo/sic-escrow · MCP: `npx -y sic-escrow-mcp`

## Test
```bash
npm install
npm test   # 7 unit tests: schemas, read-only gate, mainnet refusal, key redaction
```

Status: early-work slice (read tools + safety gates) published for proposal
evaluation. The one-command Anvil demo and README PR follow if selected.
No on-chain claim has been made. MIT.
