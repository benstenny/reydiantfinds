-- Resale Inventory Manager: add Bloom as a place to sell.
-- Run AFTER 0005_allow_full_delete.sql. Paste this whole file into Supabase > SQL Editor > New query, click Run.
--
-- What changes:
--   * Bloom joins Depop, Instagram and flea market (for "Listed on" and "Sold on").
--   * Bloom pays her itself, like Depop, so "Bloom" is also a payment method.
--   * Bloom gets a 0% fee preset. Change it in the app under Settings > Fees.

alter type sale_platform  add value if not exists 'BLOOM' after 'INSTAGRAM';
alter type payment_method add value if not exists 'BLOOM' after 'DEPOP';

alter table settings alter column fee_presets set default '{
  "DEPOP":       { "percent": 3.3, "fixedCents": 45 },
  "INSTAGRAM":   { "percent": 0,   "fixedCents": 0 },
  "BLOOM":       { "percent": 0,   "fixedCents": 0 },
  "FLEA_MARKET": { "percent": 0,   "fixedCents": 0 }
}'::jsonb;

-- Keeps any Bloom preset already saved from the Settings page.
update settings
   set fee_presets = '{"BLOOM": {"percent": 0, "fixedCents": 0}}'::jsonb || fee_presets;
