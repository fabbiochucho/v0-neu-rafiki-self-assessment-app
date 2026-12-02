# Backup and recovery plan

Status: draft, not yet tested. Lines marked **Owner to confirm** need a look at the Supabase and Vercel dashboards.

## What we must not lose

| What | Where it lives | Lost if |
|---|---|---|
| Accounts, profiles, screenings, results, consents, payments, audit log | Supabase Postgres | the database is lost or damaged |
| `ASSESSMENT_ENCRYPTION_KEY` | Vercel environment variables | the Vercel project or the variable is deleted |
| Other secrets (service role key, Flutterwave, SMTP, AI, cron, federation keys) | Vercel environment variables | same; all of these can be re-issued |
| Code and migrations (`scripts/*.sql`) | GitHub | nothing: every clone is a copy |

**The encryption key is the one thing that cannot be re-issued.** Screening answers and results are encrypted with it. A database backup without the key is unreadable, so the key needs its own copy, kept apart from the database.

## What exists today

- Supabase takes a daily backup of the database on paid plans. **Owner to confirm:** the plan, how many days are kept, and whether point-in-time recovery is on (Supabase dashboard → Database → Backups). The free plan has no backups.
- Supabase encrypts backups at rest.
- No copy of the database is kept outside Supabase.
- **Owner to confirm:** a copy of `ASSESSMENT_ENCRYPTION_KEY` is in a password manager that at least two people can reach.

## Targets

- Lose at most 24 hours of data (the daily backup).
- Be back up within 8 working hours.
- Keep backups for 30 days. A deleted account can stay in a backup for up to that long; the privacy notice should say so once the number is confirmed.

## To do before launch

1. Confirm the Supabase plan includes daily backups; upgrade if it doesn't.
2. Store the encryption key in the password manager. Record who holds it.
3. Run one restore test (below) and write the date and result here.
4. Repeat the restore test every 6 months and after any change of Supabase plan or project.

## Restore test

1. In Supabase, restore the latest backup into a **new** project (never over production).
2. Point a local copy of the app at it: set `NEXT_PUBLIC_SUPABASE_URL`, the anon key and service role key of the new project, and the production `ASSESSMENT_ENCRYPTION_KEY`.
3. Sign in with a test account that has a finished screening. Open its results. If the scores show, the backup and the key both work.
4. Delete the new project.

| Date | Who | Backup used | Result |
|---|---|---|---|
| | | | |

## If the database is lost or damaged

1. Turn on maintenance: pause sign-ups and screenings (staff panel → feature switches) so no new data is written to a broken database.
2. Restore the latest good backup in Supabase. With point-in-time recovery, pick the minute before the damage.
3. Check as in the restore test, on production.
4. Re-apply any migration from `scripts/` that was run after the backup was taken.
5. Tell people what was lost. If personal data was exposed or lost for good, the DPO decides on notifying the NDPC (within 72 hours) and the people affected. See the privacy notice for the DPO's details.

## If the encryption key leaks

Treat it as a data breach: tell the DPO first. Then replace the key. `scripts/041_rotate_encryption_key.sql` adds the two database functions used below; they can only be run with the service role (the Supabase SQL editor qualifies).

1. Make a new key of at least 32 random characters and save it in the password manager **before** anything else. If the new key is lost after step 4, the data is unreadable.
2. Take the site down in Vercel, so nobody saves an answer under the old key while you work.
3. In the Supabase SQL editor, check the old key reads everything. Both numbers must be 0:
   `select * from count_unreadable_with_key('<old key>');`
4. Re-encrypt: `select * from rotate_assessment_encryption_key('<old key>', '<new key>');`
   It returns how many answers and results it changed. If it reports an error, nothing was changed.
5. Check the new key reads everything (both numbers 0): `select * from count_unreadable_with_key('<new key>');`
6. In Vercel, set `ASSESSMENT_ENCRYPTION_KEY` to the new key, redeploy and bring the site back.
7. Sign in and open a finished screening's results to confirm.

Backups taken before step 4 can only be read with the old key. Keep the old key in the password manager, marked as retired, until those backups have expired.

`count_unreadable_with_key` is also a quick way to finish a restore test: after restoring, both numbers should be 0 for the current key.

Checked on a throwaway database with `tests/sql/rotate_key_check.sql`, and on every pull request against a fresh Supabase holding answers saved through the app (`.github/workflows/e2e.yml`). Not yet run against a copy of production.

## Restoring after an account was deleted

A restore brings back accounts deleted since the backup. After any restore, delete again every account whose deletion is recorded in the staff audit log after the backup time.
