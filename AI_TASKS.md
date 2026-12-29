# AI Tasks

## Main Developer Assignments
- [x] Inspect entire project architecture (all pages, components, lib, locales)
- [x] Run production build (npm run build)
- [x] Review all pages & nav links for bugs
- [x] Review i18n keys (uz/en/ru) completeness
- [x] Review Supabase queries & RLS
- [x] Review accessibility & mobile
- [x] Complete organizations feature (table exists but no UI)
- [x] Fix Landing page admin module visible to non-staff users
- [x] Add accessibility: Escape key closes mobile menu
- [x] Add real-time subscriptions for notifications
- [x] Make Organizations code defensive against DB schema
- [x] Add code splitting to address chunk size warning

## Independent Reviewer Assignments
- [ ] Build (tsc -b && vite build)
- [ ] Review all pages & nav links
- [ ] Review i18n keys (uz/en/ru) completeness
- [ ] Review Supabase queries & RLS
- [ ] Review accessibility & mobile

## Discovered Bugs
(none found - all pages typecheck, lint, and build cleanly)

## Files Assigned to Main Developer
- src/App.tsx (routing - added organizations routes)
- src/components/Layout.tsx (shell, auth guard, RequireAuth, real-time unread badge, Escape key handler)
- src/lib/auth.tsx (auth context)
- src/lib/supabase.ts (supabase client)
- src/lib/types.ts (TypeScript types - added Organization types)
- src/lib/hooks.ts (categories, problem marks)
- src/lib/i18n.tsx (i18n context)
- src/lib/util.ts (utilities)
- src/pages/*.tsx (all 19 pages including new Organizations, OrganizationDetail)
- src/components/ui.tsx (shared UI components)
- src/components/project/*.tsx (team, tasks, reality, proof tabs)
- src/components/AiPanel.tsx
- src/locales/{en,uz,ru}.json (added organizations keys)
- supabase/functions/ai-architect/index.ts
- vite.config.ts (code splitting via manualChunks)
