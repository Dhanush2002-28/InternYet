# VLSI Course Portal

An end-to-end VLSI course registration and documentation portal built with **React (Vite)**,
**Firebase** (Auth + Firestore) and **jsPDF**, deployable on **Vercel**.

## Features

- **Resumable registration + login** — learners sign in with Google, complete a profile with a
  required but unverified mobile number, then submit payment details. Draft progress is saved in
  Firestore.
- **Payment-gated learner access** — the learner dashboard and course documents open only after an
  admin verifies payment.
- **Registration confirmation** — registration details are recorded once; no offer-letter or
  enrollment-record document is generated.
- **Learner profiles** — title, profile picture, contact and academic information, current and
  previous qualifications, and CGPA/percentage results. Submitted enrollment details are locked.
- **Automated course certificates** — an instructor marks a student complete and a certificate PDF
  with a unique ID is issued instantly.
- **Assignments and projects** — mentors publish shared assignments; learners submit responses and
  individual projects, which mentors can grade with feedback.
- **UPI fee collection** - students are deterministically assigned one of the admin-uploaded UPI QR
  codes (any number; each can be enabled/disabled; a global pause switch stops everything).
  Students pay via a one-tap UPI deep link (per-slot UPI ID) or by scanning the QR, then
  submit payer name, bank, last-4-digit transaction ID and a compulsory payment screenshot
  for the admin to cross-verify.
- **Registration control** — admins can stop or resume new registrations; Firestore rules enforce
  the setting as well as the registration page.
- **Admin payment analytics** — verified and pending totals plus monthly verification counts.
- **Email notifications (EmailJS)** — one email after registration and one after payment verification,
  sent through a server-side API with an IP rate limit.
- **Focused portal navigation** — learner dashboard, assignments, projects, certificate/NDA
  documents, and profile.
- **Admin module** — registration control, editable learner profiles, reversible learner deactivation,
  instructor approval, user list and payments.
- **Secure by design** — role-based protected routes, fallback 404/403 pages, Firestore security
  rules, security response headers on Vercel, and passwords handled server-side by Firebase Auth.
- **Offline demo mode** — with no Firebase env vars the app runs entirely on a built-in
  localStorage mock backend (seeded admin, mentor, learners and payment records), so the portal
  can be tested on a PC without internet.
- **Installable on mobile (PWA)** - web manifest, app icons and a service worker let students
  "Add to Home Screen" / "Install app" on Android and iOS; it opens full-screen like a native
  app, and the app shell stays available offline.

## Tech stack

| Layer      | Choice                                        |
| ---------- | --------------------------------------------- |
| Frontend   | React 18 + Vite, React Router 6                |
| Auth       | Firebase Auth (Google OAuth; legacy email/password sign-in) |
| Database   | Cloud Firestore                                |
| PDF        | jsPDF (course certificate A4 landscape)             |
| Hosting    | Vercel (SPA rewrites + security headers)      |

## Quick start (offline / demo mode)

The app runs in **demo mode** whenever Firebase env vars are absent. Demo mode stores data in your
browser (localStorage) and seeds an admin, a mentor and seven learners, plus sample payment records.
Passwords are hashed (SHA-256 via WebCrypto) in demo mode; in production Firebase handles
password hashing server-side.

```bash
npm install
npm run dev
```

Open http://localhost:5173 and sign in with one of the demo accounts:

| Role    | Email             | Password    |
| ------- | ----------------- | ----------- |
| Student | student@demo.com  | Student@1234 |
| Mentor  | mentor@demo.com   | Mentor@1234  |
| Admin   | admin@demo.com    | Admin@1234   |

> This PC is offline: run `npm install` on an internet-connected machine, copy the whole folder
> (including `node_modules`) here, then `npm run dev` works fully offline in demo mode.
>
> If the copied `node_modules` is missing `jspdf`, nothing breaks: `vite.config.js` automatically
> aliases `jspdf` to the built-in offline fallback (`src/utils/pdf/jspdf-fallback.js`). PDF
> buttons then open a printable preview — use the print dialog and choose **Save as PDF**.

## Customizing your organization

Edit `src/config/organization.js` — organization name, VLSI course name, address, contact, duration,
course fee and signatory. These values appear in the UI and course certificates.

## Firebase setup (production)

1. **Create a project** at https://console.firebase.google.com.
2. **Authentication → Sign-in method**: enable **Google** and **Email/Password**. Users who sign in
   with Google are prompted once to create a password, which lets them also sign in with email.
   Phone authentication is not used; the mobile number is collected as an unverified profile field.
3. **Authorized domains** (Authentication → Settings → Authorized domains): add
   `localhost` and your Vercel domain (e.g. `yourapp.vercel.app`).
4. **Firestore Database**: create the database (production mode).
5. **Firestore rules**: open the Rules tab, paste the contents of `firestore.rules`, and click
   **Publish**. Changes to the local file do not update Firebase until published to the same project
   used by the app.
6. **Register a Web App** (Project settings → Your apps → Web) and copy the config.
7. Create `.env` from `.env.example` and fill in:

   ```
   VITE_FIREBASE_API_KEY=...
   VITE_FIREBASE_AUTH_DOMAIN=...
   VITE_FIREBASE_PROJECT_ID=...
   VITE_FIREBASE_STORAGE_BUCKET=...
   VITE_FIREBASE_MESSAGING_SENDER_ID=...
   VITE_FIREBASE_APP_ID=...
   ```

8. `npm run dev` — the demo banner disappears and the app talks to Firebase.

## Permanent learner deletion

Admins can permanently delete a learner's Firebase Auth account and active profile from
**Admin → Learners**. Before deletion, the server copies the profile and related payment,
assignment/project submission, certificate, notification, conversation/message, and post/reply
records into the admin-only `archived_students` collection. A normalized email tombstone is kept
in `deleted_student_emails`; Google sign-in with that email is rejected, and Firestore rules also
deny creation of a replacement student profile. The archived records remain available to admins.

The mobile-number availability check and reservation also use a server-side endpoint with the
Firebase Admin SDK, so the same credentials are required for phone uniqueness checks. To enable
these endpoints, add `FIREBASE_ADMIN_SERVICE_ACCOUNT_JSON` (the complete service
account JSON as one environment-variable value) and `FIREBASE_PROJECT_ID` to local `.env` and
Vercel Environment Variables. Keep this credential server-side and never commit it or prefix it
with `VITE_`. Publish the updated `firestore.rules` to Firebase. Use `vercel dev` to test the
serverless deletion endpoint locally; plain `npm run dev` includes a Vite middleware for
`/api/phone/check` but does not serve `/api/admin/delete-student`.

## EmailJS setup (optional - emails)

The portal sends a registration confirmation and payment confirmation through the server-side
`/api/send-email` endpoint. Certificate emails are intentionally disabled.

1. Create an EmailJS service and two templates: registration and payment confirmation. Use
   `email-templates/registration-confirmation.html` and
   `email-templates/payment-confirmation.html` as their HTML content.
2. Set each template's recipient to `{{to_email}}`; the service ID is `service_53xrdck`.
   Set the registration subject to `Your {{program}} registration is confirmed` and the payment
   subject to `Course payment verified — {{organization}}`. Registration variables are
   `student_name`, `organization`, `program`, `duration`, `contact_email`, `contact_phone`, and
   `registered_at`. Payment variables are `student_name`, `organization`, `fee`, `qr_slot`,
   `payer_name`, `payer_bank`, `transaction_ref`, `verified_by`, and `verified_at`.
3. Add these server-only variables to `.env` locally or Vercel:

   ```text
   EMAILJS_SERVICE_ID=service_53xrdck
   EMAILJS_PUBLIC_KEY=
   EMAILJS_PRIVATE_KEY=
   EMAILJS_REGISTRATION_TEMPLATE_ID=template_867q7tr
   EMAILJS_PAYMENT_TEMPLATE_ID=template_9h924nm
   ```

Do not prefix EmailJS keys with `VITE_`; the private key must remain server-side. The endpoint
limits requests to 30 per IP per hour per running server instance, in addition to EmailJS account
limits. Redeploy after changing Vercel environment variables.

## Roles and how accounts are provisioned

| Role    | How they get an account                                                            |
| ------- | ---------------------------------------------------------------------------------- |
| Student | Sign in with Google, enter the required mobile number and profile details, and submit payment details. Registration and payment progress resume from Firestore; dashboard access begins after admin payment verification. |
| Mentor  | **Admin** approves the mentor's **Google email** in Admin → Mentors. The mentor then signs in with that Google account; the first sign-in creates the mentor account (verified by Firestore rules). |
| Admin   | One-time setup: in the Firebase console, create the document `adminAllowlist/<your-email>` in Firestore (empty doc is fine). Then sign in with that Google account — the first sign-in creates the admin account. |

Firestore rules (`firestore.rules`) enforce:

- A Google-authenticated learner profile is created at step 1 so signup can resume. Final registration
  submission requires a valid mobile number in the profile; the number is not verified by SMS.
  Registration closure is enforced for profile creation and submission.
- Before registration is submitted, students can update their profile fields. After submission,
  only the profile picture is self-editable; `role`/`uid`/`createdAt` and registration details are
  immutable.
- Payment drafts are editable only before submission. Student routes require submitted registration
  and remain payment-only until an admin verification record is present.
- Mentors/admins can publish assignments and grade assignment and project submissions; learners can
  read shared assignments, submit their own work, and read their grades and feedback.
- Mentors can write only the legacy `internship` block on student docs (completion, certificate
  issue/revoke). Admins can also edit learner profile/enrollment fields and deactivate/reactivate
  portal access; learner records are retained and role/identity fields remain immutable.
- Notifications: self-inbox or staff-only. Payment: pause switch admin-only and enforced on
  submission writes; QR assignment does not use a client-writable rotation counter; verifications are
  mentor/admin-only.
- Only mentors/admins can list student profiles.
- Only admins manage the approved-mentors list; the `adminAllowlist` list is console-managed only.

## Deploying to Vercel

1. Push this folder to a GitHub repository:

   ```bash
   git init
   git add .
   git commit -m "VLSI course portal"
   git branch -M main
   git remote add origin https://github.com/<you>/<repo>.git
   git push -u origin main
   ```

2. At https://vercel.com → **Add New → Project** → import the repo. Vercel auto-detects Vite.
3. In **Environment Variables**, add all six `VITE_FIREBASE_*` values from your `.env`, plus the
   EmailJS variables above if email delivery is enabled and the Firebase Admin variables above
   if permanent learner deletion is enabled.
4. **Deploy**.
5. After deployment, add your `*.vercel.app` (and custom) domain to Firebase
   **Authentication → Authorized domains** for Google sign-in.

`vercel.json` already handles SPA routing (all paths rewrite to `index.html`) and adds security
headers (nosniff, referrer policy, X-Frame-Options, CSP).

## Project structure

```
src/
  config/organization.js   # your org details (used in UI + PDFs)
  firebase/                # firebase config + app init (no-op in demo mode)
  data/                    # auth.js + store.js: unified Firebase/demo data layer
  services/emailService.js # registration and payment email requests
  context/AuthContext.jsx  # session + profile state
  components/              # layout, route guards, learner profile fields, loaders
  pages/
    Landing.jsx            # public marketing page
    Login.jsx Register.jsx # auth
    CompleteProfile.jsx    # learner profile wizard (records one-time registration)
    Verify.jsx           # public certificate verification portal (/verify)
    student/               # dashboard, assignments, projects, payment, profile, documents
    mentor/                # dashboard, assignments and grading, learner directory
    admin/                 # overview, students, mentor approvals, payments, all users
  utils/pdf/               # certificate.js (jsPDF generator)
                           # jspdf-fallback.js (offline PDF preview, auto-activated)
api/send-email.js            # server-side EmailJS endpoint
api/admin/delete-student.js  # secure permanent learner deletion and archive endpoint
```

## Troubleshooting

- **`Failed to resolve import "jspdf"`** (offline PC with a partial `node_modules` copy) —
  handled automatically: `vite.config.js` aliases `jspdf` to the built-in offline fallback
  (`src/utils/pdf/jspdf-fallback.js`) whenever the real package is missing. PDF buttons then open
  a printable preview — use the print dialog and choose **Save as PDF**. To restore native PDF
  downloads, run `npm install` on an internet PC, copy `node_modules\jspdf` into this PC's
  `node_modules`, then restart `npm run dev`. No code changes needed.
- **`auth/invalid-api-key`** — a `.env` with placeholder or partial Firebase values. Delete the
  `.env` (demo mode) or fill all `VITE_FIREBASE_*` values; incomplete config now falls back to
  demo mode with a console warning instead of crashing.
- **`auth/operation-not-allowed`** — Google provider not enabled in Firebase.
- **Popup not opening** — allow pop-ups for the site, or the domain is missing from authorized domains.
- **Google signup says Firestore permission denied** — publish the current `firestore.rules` to the
  same Firebase project used by the app. Google-only profile creation is explicitly allowed for the
  first signup step; local rule-file edits are not live until published.
- **Demo data gone** — demo data lives in localStorage; use the "Reset demo data" link in the banner.
- **CSP blocking something on Vercel** — relax the CSP header in `vercel.json` if you add external assets.

- **Why deferred:** keep current scope; revisit after the Firebase + Vercel go-live is stable.
