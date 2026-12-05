-- The IMOYE summary on the Connections page is off until the person switches it on.
-- This lets that agreement be recorded with its date, like the other consents
-- (revoked, never deleted). Changes no data. Safe to run twice.
-- Until it is applied, nobody can switch the summary on, so it stays off.
alter table public.consents drop constraint if exists consents_consent_type_check;
alter table public.consents add constraint consents_consent_type_check
  check (consent_type in ('account_terms', 'assessment_data', 'federation_sync', 'ai_companion', 'imoye_summary'));
