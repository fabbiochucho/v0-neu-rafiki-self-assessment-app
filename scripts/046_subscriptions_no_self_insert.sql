-- People could give themselves Premium.
--
-- Migration 019 let any signed-in account insert its own row in public.subscriptions
-- ("subscriptions_insert_own": user_id = auth.uid()), and a new row defaults to status 'active'.
-- So one direct call to the database with {tier: 'premium'} made an active Premium plan with no
-- end date, without paying.
--
-- Plan rows are now written only by the server (service role): when a payment is started
-- (app/api/payments/flutterwave/initialize) and when it is confirmed. People can still read
-- their own rows.
--
-- BEFORE running this, check whether it was used. Every real Premium row has a payment:
--
--   select s.id, s.user_id, s.status, s.renewal_date, s.created_at
--   from public.subscriptions s
--   where s.tier = 'premium' and s.status = 'active'
--     and not exists (
--       select 1 from public.payment_transactions t
--       where t.subscription_id = s.id and t.status = 'successful');
--
-- Rows it returns were not paid for through the site. Some may be ones you set by hand;
-- any others were self-granted. Tell Claude what it returns before changing them.

drop policy if exists "subscriptions_insert_own" on public.subscriptions;
revoke insert, update, delete on public.subscriptions from authenticated;
