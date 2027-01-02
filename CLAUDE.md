# Fertile Business Solutions
Store for commercial hardware and power tools: catalogue, quotes and orders, WhatsApp
ordering, wholesale applications and an admin console.
React + Vite + Tailwind, Express API, Supabase, Cloudinary. The repo is public.

Read the `CONTEXT.md` in a folder before opening its files.

## Which folder to open
| Job | Open |
|---|---|
| Storefront and admin UI | `src/` |
| API, orders, admin actions | `api/` |
| Tables | `supabase/` |
| Icons, manifest, SEO files | `public/` |
| Routing and caching | `vercel.json` |

## Know before you start
- Deploy and merge only with the qcystore / qcyghana accounts. If Vercel blocks a deploy,
  stop and report it.
- `api/index.ts` is the whole API, both live and local (`server.ts` mounts it).
- `npm run lint` type-checks.
- Public repo: never commit keys or customer data.
- Skip `bun.lock`, `public/assets`.
