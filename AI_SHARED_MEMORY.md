# AI Shared Memory - solvara

## Project
- Vite + React + TS + Supabase
- Path: /home/bobomurod/Documents/solvara start tup loyiha
- Dev server: http://localhost:5174 (5173 in use)

## Pages
Landing, Auth (Login/Signup), Radar, ProblemDetail, Connect, Projects, ProjectDetail, Launch, LaunchDetail, PublicProfile, MyProfile, Notifications, Admin, AdminAccess, Password, Organizations, OrganizationDetail.

## Status
- Typecheck: pass
- Lint: pass
- Build: pass (chunk size warning eliminated via code splitting)

## New Features (session 1)
- Organizations page: /organizations (list + create form)
- Organization detail page: /organizations/:id (members, projects)
- Organizations nav link in header
- Admin module hidden from non-staff users on Landing page

## New Features (session 2)
- Accessibility: Escape key closes mobile menu in Layout
- Real-time: Notifications page subscribes to Supabase real-time (INSERT/UPDATE)
- Real-time: Layout unread badge updates via Supabase real-time
- Organizations: Defensive try/catch on organization_members and projects queries

## New Features (session 3 - production prep)
- Code splitting: vite.config.ts manualChunks splits vendor-react, vendor-supabase, vendor
