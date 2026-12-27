# CafeOS Template Branches

This repository provides **two template branches** sharing the exact same core database schema (`tenants`, `users`, `menu_categories`, `menu_items`, `alembic_version`), so any cafe can start lightweight and upgrade seamlessly later.

| Branch | Purpose | Baseline Tag |
| --- | --- | --- |
| `main` | **Full CafeOS** — QR table ordering, cart, billing, Kitchen Display (KDS), WebSockets, staff, analytics, feedback, themes, Supabase Storage | `full-v1.0` |
| `template/menu-only` | **Digital Menu Only** — Read-only QR menu (`/` & `/m/:slug`), categories, items, image uploads, 11 themes, single printable QR code, settings. Zero ordering/cart/WS/KDS code. | `menu-only-v1.0` |

## Launch a New Cafe
1. **Supabase:** Create a project and add a public `menu-images` Storage bucket (5 MB limit; `image/jpeg`, `image/png`, `image/webp`, `image/gif`).
2. **Render:** Create a web service from either `main` (Full OS) or `template/menu-only` (Menu Only), or a client-specific branch/repo derived from it. Set:
   - `DATABASE_URL` (Supabase Session Pooler URI)
   - `SECRET_KEY` (strong unique string)
   - `FRONTEND_URL` (Vercel URL, no trailing slash)
   - `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`
   - `ENVIRONMENT=production`
3. **Vercel:** Deploy `frontend/` from the same branch with `VITE_API_URL` set to the Render URL.
4. **Setup:** Open `https://<cafe-domain>/setup` to create the cafe & admin login.

## Upgrade a Menu-Only Cafe to Full OS
Because `template/menu-only` keeps the same Alembic migrations and table schema (`e2a4b6c8d0f1`), upgrading is zero-migration-conflict:
1. Point the cafe's Render + Vercel services from `template/menu-only` → `main` (or a client branch from `main`).
2. Set `UPDATE public.tenants SET mode = 'full_os' WHERE slug = '<slug>';` in Supabase.
3. All existing categories, items, uploaded images, themes, and admin logins carry over intact.

## Sync Shared Fixes (Full → Menu-Only)
```powershell
git checkout template/menu-only
git cherry-pick <commit-sha-from-main>
```

## Optional Local Pruning on `template/menu-only`
`recharts`, `canvas-confetti`, and `@types/canvas-confetti` are no longer imported on this branch (Vite tree-shakes them out of the bundle). To remove them from `package.json` cleanly, run inside `frontend/`:
```powershell
npm uninstall recharts canvas-confetti @types/canvas-confetti
```
