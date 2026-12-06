# NEXTGEN ESPORTS

**COMPETE. PLAY. DOMINATE.**

A full-stack eFootball esports tournament management platform built with React, Tailwind CSS, Express, Node.js SQLite ACID relational storage, and Firebase Firestore rules integration.

## Key Security & Governance Architecture
- **Admin-Only Official Scoring**: Only the authenticated administrator (`254112167030`) can approve player submissions or create, edit, reopen, and delete official match scores.
- **Pending Isolation**: Player-submitted results remain in `pending` state (`RESULT SUBMITTED — WAITING FOR ADMIN APPROVAL.`) and never alter `official_match_results` or `leaderboard_entries` until approved inside a database transaction.
- **Immutable Score Audit Trail**: Every official score entry, edit, reopen, or deletion records the administrator identifier, previous score, new score, timestamp, and mandatory reason.
- **PII Protection**: Public player directories and profiles never expose WhatsApp phone numbers or password hashes.

## Setup & Running Locally
1. Install dependencies:
   ```bash
   npm install
   ```
2. Configure environment variables (optional overrides in `.env` or runtime Secrets):
   - `ADMIN_PASSWORD`: Optional server-side password for administrator identifier `254112167030`. If left unset, visit the Administrator Portal (`Administrator Login`) on first launch to claim and lock the administrator password securely.
   - `WHATSAPP_API_TOKEN` and `WHATSAPP_PHONE_NUMBER_ID`: Optional Meta WhatsApp Cloud API credentials for automated OTP delivery.
3. Start development server on port `3000`:
   ```bash
   npm run dev
   ```
4. Build for production:
   ```bash
   npm run build
   npm start
   ```

## Administrator Setup (`254112167030`)
1. Open the **Administrator Portal** link in the footer or login page.
2. On first run (when `ADMIN_PASSWORD` is not set in environment secrets), complete the **Initialize Administrator Access** form for identifier `254112167030`.
3. Once claimed, the bootstrap endpoint permanently locks and cannot be reused.
4. Optional Two-Factor Authentication (TOTP) can be enabled inside **Admin Console → Website Settings**.

## Sample Development Player Accounts
- **Gaming Username**: `KaitoVortex` | **Password**: `CompetePlay2026!`
- **Gaming Username**: `NovaStriker` | **Password**: `CompetePlay2026!`

## Running Automated Security & Workflow Tests
```bash
node --test tests/security_and_workflows.test.ts firestore.rules.test.ts
```
