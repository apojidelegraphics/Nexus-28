# Nexus Knowledge Base backend (Convex)

Your info (about me, facts, notes, files, links) and the training side (Teach Nexus queue → Admin review → lessons).
Sign-in is the normal Nexus account: Convex checks Supabase's sign-in tokens (see auth.config.ts). Nothing to set in Supabase.

| File | What's in it |
|---|---|
| schema.ts | tables: items, teach, lessons, admins |
| kb.ts | your knowledge base (only you can read it) |
| teach.ts | Teach Nexus: send facts and corrections |
| lessons.ts | approved lessons agents use |
| admin.ts | Admin → Knowledge: review queue, lessons, docs import, counts (team checked against Supabase admin_roles) |
| lib.ts | sign-in checks, limits, scrub |
| knowledge.test.ts | tests (`npm run test:kb`) |

Deploy: `npx convex deploy` (production). While working on it: `npx convex dev`.
