# NIVASA — Smart Hostel Management & Student Living Platform

> *A smarter place to belong.*

NIVASA is a modern, full-stack hostel management platform connecting **Students**, **Wardens**, **Mess Managers**, **Security Guards**, **Maintenance Staff**, and **Super Administrators**.

---

## Project Structure

```text
.
├── client/                  # React + TypeScript + Vite + Tailwind CSS v4 frontend
│   └── src/
│       ├── components/ui/   # Design system (Button, Card, Badge, Modal, Input, etc.)
│       ├── components/layout/ # App shell, responsive sidebar & topbar
│       ├── context/         # Auth & toast notification state
│       ├── lib/             # API client, formatting helpers
│       └── pages/           # Landing, Login, and all role dashboards & modules
├── server/                  # Node.js + Express + TypeScript + Zod backend
│   └── src/
│       ├── config/          # Environment loader
│       ├── data/            # Seeded persistent JSON store (swap-ready for Supabase)
│       ├── middleware/      # JWT auth & strict backend RBAC
│       ├── routes/          # Modular REST API endpoints
│       └── utils/           # Password hashing, HMAC QR signing, audit helper
└── supabase/
    └── schema.sql           # Production PostgreSQL schema (multi-hostel ready)
```

---

## Quick Start (Zero Setup Required)

```bash
# 1. Install dependencies for root, server, and client
npm run install:all

# 2. Copy env examples (optional — sensible dev defaults are built in)
cp server/.env.example server/.env
cp client/.env.example client/.env

# 3. Start both backend (http://localhost:4000) and frontend (http://localhost:5173)
npm run dev
```

---

## Demo Accounts (Pre-seeded)

Use any of these accounts on the `/login` page (all passwords are `password123`):

| Role | Roll / Employee ID | Name |
| --- | --- | --- |
| Student | `23CS104` | Aarav Sharma |
| Student | `23EC218` | Priya Nair |
| Warden | `EMP-WRD01` | Dr. Meera Kulkarni |
| Mess Manager | `EMP-MSS01` | Rajesh Verma |
| Security Guard | `EMP-SEC01` | Vikram Singh |
| Maintenance Staff | `EMP-MNT01` | Suresh Yadav |
| Super Admin | `EMP-ADM01` | Ananya Iyer |

---

## Security Highlights

- Passwords hashed with `bcryptjs`.
- Signed JWT authentication with strict **backend RBAC** middleware (`requireAuth` + `requireRoles(...)`) on every protected endpoint.
- Time-limited, **HMAC-SHA256 signed QR passes** verified server-side — tampering with or replaying a QR code is detected and flagged in Gate Logs.
- Request validation via `zod` on all mutating endpoints.
- Secret keys (`JWT_SECRET`, `QR_SECRET`, `RAZORPAY_KEY_SECRET`, `GEMINI_API_KEY`) stay strictly on the server and are never exposed to `client/`.
- Audit logs track sensitive operations (role changes, outpass decisions, payments, fee updates, QR flags).

---

## Production Upgrade Path (for your 3-developer team)

1. **Database (Supabase)**: Run `supabase/schema.sql` in Supabase SQL Editor, then swap the repository functions in `server/src/data/store.ts` to query Supabase PostgreSQL.
2. **Payments (Razorpay)**: Add `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` (Test Mode) in `server/.env`.
3. **AI Assistant**: Add `GEMINI_API_KEY` in `server/.env` to connect live LLM responses grounded in your hostel's real-time context.
4. **Deployment**:
   - Frontend (`client/`) → **Vercel** (set `VITE_API_URL` to your Render backend URL).
   - Backend (`server/`) → **Render** (set `CLIENT_URL`, `JWT_SECRET`, `QR_SECRET`).
