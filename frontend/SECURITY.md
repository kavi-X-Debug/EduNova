# Security and data integrity

## Read this first
The app currently runs on mock data in the browser. **There is no real sign-in, and anyone can edit data stored in their
own browser.** The checks in the app are a safety net and a rehearsal for the real rules. Do not enter real children's data until the
database in `supabase/` is connected and the go-live list below is done.

## What protects what

| Layer | Where | Protects against |
|---|---|---|
| Database rules (ready, **not connected yet**) | `supabase/migrations/0001_secure_schema.sql` | Reading other people's data, changing progress or roles, fake marks, double points, altered audit log |
| Access rules in the app | `src/mocks/access.ts` | Screens asking for data the person may not see. Every service method must have a rule or the code does not compile |
| Input and storage checks | `src/mocks/validate.ts`, `restoreGames`, `restoreRewards` | Impossible values, damaged or edited browser storage |
| Session rules | `src/store/sessionPolicy.ts`, `src/app/SessionGuard.tsx` | Edited roles, forgotten sign-outs on shared computers (30 minutes), staying signed in in another tab |
| Browser policy | `security-headers.ts`, `vercel.json` | Injected scripts, the site being framed by another site, unwanted device access |

`public/engage/` is a standalone demo with inline scripts, so `vercel.json` leaves it out of the policy. It handles no user data.

## Who can see what

| Data | Student | Own teacher | Other teacher | Admin |
|---|---|---|---|---|
| Own mastery | yes | yes | no | no |
| Quiz answers, points, games, revision | yes | no | no | no |
| Wellbeing prompts | no | yes | no | no |
| User list, curriculum, audit log | no | no | no | yes |

## Nova the tutor
- The NVIDIA key is read only by `server/`, from `server/.env`, which Git ignores. The browser never sees it.
- With a key, a child's question and the last few messages go to NVIDIA. Phone numbers, emails and names are removed where they can
  be recognised, but not every name can be. The free key is for testing: do not use it with real children.
- Messages about being hurt or unsafe are never sent to an AI. They get a fixed answer with the 1929 child helpline.
- AI replies are checked on the server and show their source. A reply that fails a check is replaced by the lesson's own words.
- The microphone starts only when the child presses the button. Some browsers, such as Chrome, send the sound to their own
  speech service. The app says so first and keeps no recording.
- The tutor server has no sign-in yet, so it listens on this computer only. Add sign-in before putting it on the internet.

## Tests
`npm test` includes attacks on all of this. `supabase/tests/security.test.ts` runs the migration on a real Postgres engine
(PGlite). Supabase's own sign-in and API are not part of that test.

## Known limits
- Game results are reported by the browser, so they can be faked. The database limits them and never lets them change mastery.
- The audit log detects edited entries and entries removed from the middle. Removing the *newest* entries is only visible if you
  keep a copy of the latest `hash` somewhere else.
- Fonts load from Google, which sees visitors' IP addresses. Hosting the fonts yourself removes that.

## Before going live
1. Create the Supabase project, apply the migration, and run its security advisor.
2. Replace the mocks in `src/services/index.ts` with real services. Add the Supabase URL to `connect-src` in
   `security-headers.ts` and `vercel.json` (a test fails if they differ).
3. Remove the demo sign-in. Require strong passwords, and two-step sign-in for teachers and admins.
4. Make the first admin by hand in the SQL editor. After that, use `set_user_role`.
5. Keep the service key and any AI key on the server only. Never put them in a `VITE_` variable: those are public.
6. Turn on backups and practise restoring one.
7. Get parental consent, and legal advice on Sri Lanka's Personal Data Protection Act, before storing children's data.

Report a security problem privately to the maintainers, not in a public issue.
