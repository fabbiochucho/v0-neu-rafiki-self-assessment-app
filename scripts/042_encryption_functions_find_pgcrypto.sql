-- The four functions from 010 that encrypt and decrypt answers and results looked for
-- pgcrypto in the public schema only. Supabase installs pgcrypto in the "extensions"
-- schema, and there the functions fail with "function pgp_sym_encrypt does not exist",
-- so no answer can be saved. Found by the end-to-end test on a fresh Supabase.
-- This lets them look in both places. Changes no data. Safe to run twice.
alter function public.get_assessment_response(uuid, text) set search_path = public, extensions;
alter function public.get_assessment_result_recommendations(uuid, text) set search_path = public, extensions;
alter function public.upsert_assessment_response(uuid, uuid, text, integer, text) set search_path = public, extensions;
alter function public.upsert_assessment_result(uuid, text, integer, integer, numeric, text, text, text) set search_path = public, extensions;
