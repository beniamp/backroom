# Backroom app

## Local setup

Install dependencies and start Supabase:

```bash
npm install
npx supabase start
```

Create `.env.local` from `.env.example`. Copy the local `PUBLISHABLE_KEY` from `npx supabase status` into `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`; keep `SECRET_KEY` out of app configuration. Then start Next.js:

```bash
npm run dev
```

Open [http://127.0.0.1:3000](http://127.0.0.1:3000). Local email confirmation messages are available in Supabase’s Mailpit at [http://127.0.0.1:54324](http://127.0.0.1:54324).

Reset the local database and apply migrations with `npx supabase db reset`. Run the saved database checks with `npx supabase test db`.

Run the app checks with `npm run check` (lint, unit tests, production build). Run the database suite with `npm run test:db` while the local Supabase stack is running. See [OPERATIONS.md](OPERATIONS.md) for deployment, backup, restore, monitoring, and maintenance procedures.

After signing in, use **Review** for due cards across the library, or choose **Review this topic** from a topic’s flashcard section. **History** shows the 100 most recent reviews.

Open **Graph** from the app navigation to explore active topics and their direct links. Select a node to inspect its connections; larger libraries are split into pages.
