# ADR 012: Stage 12 — operator balance monitoring and funding UX

| Status | **Implemented** |
|--------|-----------------|
| Date | 2026-11-26 |

## Balance service

`resolveAuthenticatedOperatorBalanceSnapshot` resolves the authenticated customer's wallet server-side, fetches OKB via RPC, returns wei strings + `checkedAt` + `status: ok | unavailable`. RPC failures never return `balanceWei: "0"`.

## Threshold

| Env | Default |
|-----|---------|
| `TAPEHOST_OPERATOR_LOW_BALANCE_WARNING_WEI` | `10000000000000000000` (0.01 OKB) |
| Fallback | `TAPEHOST_OPERATOR_MIN_BALANCE_WEI` |

## UI

- `OperatorFundingUx` on `DashboardLayout`: banner + once-per-session modal (`sessionStorage`).
- `/operator` hub: QR, refresh, last-checked, no manual wallet creation.

## Tests

See test report in Stage 12 delivery.