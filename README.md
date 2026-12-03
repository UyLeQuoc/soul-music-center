![SOUL MUSIC CENTER](docs/images/banner.png)

# SOUL MUSIC CENTER · Music school management

A web app for running a music school: classes, schedules, attendance, students, fees, teacher and staff pay,
leads, marketing, reports and finance, across several branches. Everyone signs in and sees the same live data.
The interface is in Vietnamese.

- **Frontend:** Vite, React 19, TypeScript, Tailwind CSS v4, shadcn/ui. Deployed on Vercel.
- **Backend:** Supabase (Postgres with row-level security, Auth, Realtime, Edge Functions).
- **No data loss:** deleting moves a row to the Trash. Every change is written to a change history (`audit_log`).
  A nightly GitHub Actions job backs up the database, and Settings has a JSON backup download.

## Screenshots

Taken on a throwaway branch with fake data.

| Admin overview | Reports (manager) |
| --- | --- |
| ![Admin overview](docs/images/overview.png) | ![Reports page seen by a manager](docs/images/reports.png) |

| Teacher: own schedule, read only | Teacher on mobile |
| --- | --- |
| ![A teacher sees only their own classes](docs/images/teacher-schedule.png) | <img src="docs/images/teacher-mobile.png" alt="Teacher schedule on a phone" width="280"> |

## Features

| Area | What it covers |
| --- | --- |
| Schedule | Weekly class schedule, rooms, one-day time change, makeup classes, free trial lessons |
| Attendance | Per-session marks, substitute teachers, pay by entered minutes |
| Students and leads | Student records, learner levels, leads pipeline, marketing events |
| Fees | Invoices, payments, receipts |
| People | Teachers (with free-time board), staff, work schedules, check-in and check-out, tasks and KPIs |
| Reports | Attendance, revenue, enrolment, staff report, clickable figures with drill-down |
| Finance | Incomes, expenses, pay rates, commissions, payee accounts |
| Admin | Branches, accounts, settings, change history, trash |

## Roles

Five roles. Access is enforced twice: in the UI (menu and route guard) and in the database (row-level security).

| Role | Can do |
| --- | --- |
| **Staff** | Every page except the "Manage" group (Reports, Finance, Branches, Accounts, Settings, History, Trash). Deleting moves rows to the Trash. |
| **Manager** | Everything staff can, plus Reports. |
| **Teacher** | Sees only their own teaching schedule (read only) and registers their own free time. Cannot take attendance, and sees no student contacts, fees, pay or other staff. |
| **Branch admin** | Full rights inside the branches assigned to them, including Finance, Settings, History and Trash. Can create staff, manager and teacher accounts for their own branches. Cannot see other branches or open the Branches page. |
| **Admin** | Highest role. Sees every branch, manages branches and every account. |

Nobody can sign up on their own. An admin creates accounts under **Accounts** (email plus an initial password), and
users change their own password from the key button in the sidebar. A teacher account is linked to a teacher record
when it is created.

## Run locally

On Windows with nothing installed, follow the step-by-step guide in Vietnamese: [HUONG-DAN-WINDOWS.md](HUONG-DAN-WINDOWS.md).

Requires Node 22+ and pnpm.

```bash
pnpm install
cp .env.example .env.local   # fill in your Supabase keys
pnpm dev
```

Other commands:

```bash
pnpm build      # typecheck and production build
pnpm lint       # oxlint
pnpm preview    # serve the production build
```

Local development talks to whichever Supabase project is in `.env.local`. Use a separate project for experiments.

## Environment variables

| Variable | Where | Notes |
| --- | --- | --- |
| `VITE_SUPABASE_URL` | Frontend, Vercel | Public, ends up in the bundle |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Frontend, Vercel | Public (publishable key) |
| `SUPABASE_URL` | Local scripts only | Never put it on Vercel or GitHub |
| `SUPABASE_SECRET_KEY` | Local scripts only | Server-side key, keep it secret |
| `SUPABASE_DB_PASSWORD` | Local scripts only | Used for `supabase db push` and direct SQL |

Never commit `.env.local`. It is git-ignored.

## Database

- Schema, row-level security, history triggers and the `load_branch` loader: `supabase/migrations/`, applied in
  timestamp order. Apply to a linked project with `supabase db push`.
- Edge Functions: `supabase/functions/admin-users` (account management, role and branch rules) and `post-stats`.
  Deploy with `supabase functions deploy admin-users --use-api`.
- Auth settings (sign-up disabled): `supabase/config.toml`, applied with `supabase config push`.

## Scripts

```bash
# Create the first admin account
node --env-file=.env.local scripts/create-user.ts <email> <password> "<Full name>" admin

# Roles: admin | branch_admin | manager | staff | teacher
# A teacher account also needs a teacher link, set later under Accounts.

# Import (or re-import without duplicates) a JSON backup from the old single-file HTML app
node --env-file=.env.local scripts/import-legacy.ts <backup.json> [branch-id]
```

## Automatic backup

1. Push the repo to GitHub (keep it private if it points at real school data).
2. In the Supabase dashboard open **Connect** and copy the **Session pooler** connection string.
3. Run `gh secret set SUPABASE_DB_URL` and paste it.
4. Actions, then **Sao lưu database**, then Run workflow to test. It then runs every night at 01:00 (Vietnam time)
   and keeps files for 90 days.

Restore with `pg_restore --clean --if-exists --no-owner -d "<connection string>" public.dump`.

## Deploy

The frontend deploys to Vercel on every push to `main`. Only `VITE_SUPABASE_URL` and
`VITE_SUPABASE_PUBLISHABLE_KEY` are needed there. Migrations and Edge Functions are applied by hand with the
Supabase CLI, not by the Vercel build.

## License

Source-available, not open source. You may read, study and run the code for non-commercial purposes. Commercial
use, redistribution and hosting it as a service need written permission. See [LICENSE](LICENSE). A commercial
licence is available on request.
