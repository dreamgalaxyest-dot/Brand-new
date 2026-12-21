-- Double-entry payment ledger. One row per account movement; transaction_id is globally unique.
CREATE TABLE IF NOT EXISTS ledger_entries (
  id             bigserial PRIMARY KEY,
  transaction_id text NOT NULL UNIQUE,
  match_id       text REFERENCES matches (id),
  account_code   text NOT NULL,   -- ESCROW_HOLD | PAYPAL_PAYOUT | STRIPE_PAYOUT | PLATFORM_REVENUE_CUT
  processor      text NOT NULL,   -- 'stripe' | 'paypal'
  debit_cents    integer NOT NULL DEFAULT 0,
  credit_cents   integer NOT NULL DEFAULT 0,
  created_at     timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ledger_entries_account_code_chk
    CHECK (account_code IN ('ESCROW_HOLD', 'PAYPAL_PAYOUT', 'STRIPE_PAYOUT', 'PLATFORM_REVENUE_CUT')),
  CONSTRAINT ledger_entries_processor_chk
    CHECK (processor IN ('stripe', 'paypal')),
  CONSTRAINT ledger_entries_amounts_chk
    CHECK (debit_cents >= 0 AND credit_cents >= 0)
);

CREATE INDEX IF NOT EXISTS ledger_entries_match_idx ON ledger_entries (match_id);
CREATE INDEX IF NOT EXISTS ledger_entries_account_idx ON ledger_entries (account_code, created_at DESC);
