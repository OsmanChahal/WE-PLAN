# WE PLAN

Plan your day and your workouts together with friends. An app for Android and iPhone that
installs from the browser, without an app store.

- **Shared days.** Everyone in a room sees each other's tasks live, and can react to them.
  Private tasks stay private.
- **Repeating tasks.** Every day or on chosen weekdays. Change or delete one day, or all
  days ahead.
- **Summaries.** Each room sends everyone's progress daily, weekly or both, at a time you
  choose.
- **Workouts.** A few questions become a four-week plan for home or the gym. A 3D man or
  woman shows how to do each of the 42 exercises.
- **English and Arabic**, light and dark.

To put it online, follow [docs/SETUP.md](docs/SETUP.md).

## Built with

React, TypeScript, Vite, Tailwind CSS and Three.js for the app. Supabase for accounts, the
database, live updates and notifications. GitHub Pages for hosting.

## Run it on your computer

Needs Node.js 22.13 or newer and Docker.

```bash
npm install
```

```bash
npx supabase start
```

```bash
npm run dev -- --mode test
```

The local copy has no Google login. The end-to-end tests sign in without it. To use your
online project instead, copy `.env.example` to `.env`, fill it in, and leave out
`-- --mode test`.

## Checks

| Command                | What it does                                                    |
| ---------------------- | --------------------------------------------------------------- |
| `npm run format:check` | Checks the formatting. `npm run format` fixes it.               |
| `npm run lint`         | Looks for mistakes                                              |
| `npm run typecheck`    | Checks the types, including every translated text               |
| `npm test`             | Tests the database rules, workout plans, animations and screens |
| `npm run test:e2e`     | Uses the app like two people would. Needs `npx supabase start`  |

## Where things are

| Folder                      | What is in it                                           |
| --------------------------- | ------------------------------------------------------- |
| `src/features`              | The screens                                             |
| `src/features/figure`       | The 3D figures. `motions.ts` holds every movement       |
| `src/features/workout`      | The exercise library, plan rules and workout player     |
| `src/data`                  | Reading and saving                                      |
| `src/i18n`                  | All text, in English and Arabic                         |
| `src/sw.ts`                 | Runs in the background: offline start and notifications |
| `supabase/migrations`       | The database, in order                                  |
| `supabase/functions/notify` | Sends notifications                                     |

## Good to know

- Privacy is enforced by the database, in `0004_security.sql`, not by the screens.
- Once the app is online, never edit an existing migration. Add a new file instead.
- After changing a table, update `src/lib/database.types.ts`. A test fails if they differ.
- This repository is public. Never commit `.env`, the Supabase secret key or an access
  token. The project URL and publishable key are public by design.
