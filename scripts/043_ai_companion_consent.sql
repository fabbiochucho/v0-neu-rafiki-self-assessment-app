-- The AI companion now asks for consent before first use and the server checks it
-- (lib/companion/consent.ts). This lets that consent be recorded. Changes no data.
-- Safe to run twice. Until it is applied, nobody can agree, so the companion stays closed.
alter table public.consents drop constraint if exists consents_consent_type_check;
alter table public.consents add constraint consents_consent_type_check
  check (consent_type in ('account_terms', 'assessment_data', 'federation_sync', 'ai_companion'));
