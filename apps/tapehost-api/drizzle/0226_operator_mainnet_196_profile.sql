-- Rewrite legacy mainnet fork profile strings in dewebPublish snapshots.
UPDATE "deployment"
SET "dewebPublish" = jsonb_set(
  jsonb_set(
    "dewebPublish",
    '{networkProfile}',
    to_jsonb('operator-mainnet-196'::text),
    true
  ),
  '{profile}',
  to_jsonb('operator-mainnet-196'::text),
  true
)
WHERE COALESCE("dewebPublish"->>'networkProfile', "dewebPublish"->>'profile') = 'operator-mainnet-fork';