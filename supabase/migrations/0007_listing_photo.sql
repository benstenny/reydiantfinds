-- Resale Inventory Manager: a separate listing photo.
-- Run AFTER 0006_bloom.sql. Paste this whole file into Supabase > SQL Editor > New query, click Run.
--
-- What changes:
--   * Front, back and styled stay her quick inventory photos.
--   * A new listing photo per item: the edited one (item on the shop background) she posts on
--     Depop and her other listings. Stored in the same private item-photos bucket.

alter table items add column if not exists photo_listing_path text;
