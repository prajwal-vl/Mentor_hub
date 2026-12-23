# ADSE Mentoring • University setup

[Public site](https://adse-mentoring.robedfairy256.chatgpt.site) · [Temporary preview](https://adse-mentoring.robedfairy256.chatgpt.site/?preview=1)

The public build runs in preview until a university operator deploys configured assets. Preview changes stay in memory. Use only non-sensitive files there. The university subdomain adse-mentoring.christuniversity.in would need approval and DNS changes by CHRIST IT. If the domain changes, update your browser origins and Firebase authorized domains as well.

## What changed

This version uses managed Firebase Authentication and Firestore for access control, assignments, portfolio records and announcements. Google Drive receives a personal backup after a student saves. There is no application server to operate. Google Picker is no longer required. Data from a previous Drive-only deployment is not automatically migrated. Old Drive shares must be reviewed and revoked separately. Do not enable real records without data processing approval.

## 1. University accounts and ownership

Have CHRIST IT approve the app, region, budget, retention and university domain names. Use a dedicated department Google Workspace account for ADMIN_EMAIL. Use separate staff and student domains with lower-case primary email addresses. The current defaults assume btech.christuniversity.in and christuniversity.in. If faculty and students share one domain, adapt the role model before enabling access.

## 2. Set up Google and Firebase in the same project

1. Create a department-owned project in [Firebase Console](https://console.firebase.google.com/), or add Firebase to the existing university Google Cloud project. Select the same project for every step.
2. In Firebase Project settings → General → Your apps, register a Web app. Copy the browser configuration fields apiKey, projectId and appId into FIREBASE_API_KEY, FIREBASE_PROJECT_ID and FIREBASE_APP_ID. The project ID here is the text ID. The app ID normally includes :web:. These replace the old Picker key and numeric project setting.
3. Choose Build → Authentication → Sign-in method. Enable Google only. Select the department support email. Add localhost for local testing and adse-mentoring.robedfairy256.chatgpt.site under Settings → Authorized domains. Use a separate staging project for test data.
4. Choose Firestore Database → Create database. Use the default database in Native mode and start in production mode. Choose a university-approved region close to users. Keep access closed until you deploy the rules in step 4.
5. In the [Cloud Console](https://console.cloud.google.com/) enable the [Drive API](https://console.cloud.google.com/apis/library/drive.googleapis.com). Configure [Google Auth Platform](https://console.cloud.google.com/auth/branding) with a monitored email, the app name ADSE Mentoring and the required audience. Use Internal if all users are in the same organization. Otherwise use External testing with named test accounts until consent, verification and IT requirements are complete.
6. Under Data Access configure openid, email, profile and https://www.googleapis.com/auth/drive.file. The app uses a shared consent flow for both domains. All roles are asked for Drive file access, but the app writes backups only for students. Ask IT to confirm consent policy and reduce the grant for staff before wider use.
7. In [Clients](https://console.cloud.google.com/auth/clients) edit the Web client associated with Firebase Google sign-in. Use its client ID ending in .apps.googleusercontent.com for GOOGLE_CLIENT_ID. Keep any existing Firebase redirect URI. Add these Authorized JavaScript origins without trailing slashes or paths.

    http://localhost
    http://localhost:8203
    https://adse-mentoring.robedfairy256.chatgpt.site

Remove obsolete origins after migration. For deployment elsewhere add the exact new HTTPS origin. Restrict browser keys to approved origins and necessary Firebase services. Never enter a client secret, password or service account key in this project.

[Firebase setup](https://firebase.google.com/docs/web/setup) · [Google sign-in](https://firebase.google.com/docs/auth/web/google-signin) · [OAuth token model](https://developers.google.com/identity/oauth2/web/guides/use-token-model)

## 3. Build

Use a current supported Node 22 release (22.16 or later) and Python 3. In PowerShell in the extracted project folder run

    npm.cmd ci --legacy-peer-deps
    if (!(Test-Path .env)) { Copy-Item .env.example .env }
    notepad .env

Fill the seven settings in .env. For existing installations replace earlier Picker settings.

    ADMIN_EMAIL=
    STUDENT_DOMAINS=btech.christuniversity.in
    MENTOR_DOMAINS=christuniversity.in
    GOOGLE_CLIENT_ID=
    FIREBASE_API_KEY=
    FIREBASE_PROJECT_ID=
    FIREBASE_APP_ID=

All seven fields will be visible in the browser. Run npm.cmd run production. This generates dist/ assets and firestore.rules from rules.template. It validates basic configuration only. Editing a local file never changes the hosted site until redeployment.

## 4. Apply access rules and test

Have the project administrator review the generated firestore.rules file in an isolated staging project. Run the [Firebase emulator](https://firebase.google.com/docs/firestore/security/test-rules-emulator) to test allowed and denied cases before live deployment. In the Firebase console open Firestore Database → Rules, paste the generated rules, review and publish only to the intended dedicated database. This changes the database's entire ruleset. Alternatively use the Firebase CLI from the project directory with the correct project ID.

    firebase login
    firebase deploy --only firestore:rules --project YOUR_FIREBASE_PROJECT_ID
    python -m http.server 8203 --bind 127.0.0.1 --directory dist

Open http://localhost:8203. If a mentor query requests an index, use the Firestore error link to create the requested index on the students collection. Test two students, two mentors, an unassigned user, a suspended user and the administrator. Verify cross-student reads, grade verification, faculty edits, admin-only notice writes and direct requests outside the UI are denied as appropriate. Test two devices editing the same record. Reassign a student and verify the old mentor loses future reads. Check existing copies and browser sessions separately.

Deploy only dist/ at the root of the approved HTTPS host, with .mjs served as JavaScript. Keep the configured build out of the public source repository. Rebuild and redeploy the rules and the website together whenever roles or domains change.

## 5. Operate the portal

- Sign in as the dedicated admin, then choose Import Excel. The first sheet must contain these seven headers in this order.

    Registration | Name | StudentEmail | MentorEmail | Semester | Section | Programme

- Use text for registration numbers, semester 1 to 8, no formulas and one row per student. Workbooks are limited to 3 MB and 10,000 rows. Use approved addresses only. The app checks the workbook before you confirm it.
- Existing student records are updated by email. Importing a student activates their account. Omitted users keep existing access. A suspended mentor must be restored before reuse. Monitor partial failures and reconcile completed batches before retrying. Avoid concurrent administrative changes during a bulk import.
- Use Mentors to add, suspend or restore faculty. Use Allotments to search by name, ID, student email or mentor email, reassign mentees and suspend or restore students.
- Announcements are in-app notices. A single post is distributed via a listener for the ten latest announcements. It does not send email or SMS.
- The first name comes from Google, with the roster as fallback. Only active accounts with the relevant assignment can access records. Student edits back up the student contribution file in their own Drive. Sessions and mentor decisions are in Firestore. Backups are not authoritative and may remain after suspension.
- The preview shows the first active student and up to 20 mentees after a temporary Excel import. The live system loads the signed-in student's record, paginates mentors at 20 mentees, and paginates administrators at 40 directory rows. The review count covers the current mentor page.

## 6. Capacity and release gate

One local synthetic Excel test validated 10,000 student rows with 500 mentors. This is not a concurrent sign-in or production load test. The browser bundle defers Firebase loading until configured. An initial student view reads one assignment, two record documents and up to ten recent announcements. At 10,000 fresh sessions that could mean 130,000 document reads before security-rule reads and retries. A single new announcement can generate 10,000 additional listener reads. The design therefore needs a quota and budget review. Avoid simultaneous first-time account creation from the same campus IP without advance coordination with Firebase.

Use isolated staging with approved synthetic identities. Measure browser sign-in, time to first usable dashboard, read/write delays, notice delivery, failed requests and quota responses. Warm up gradually at 100, 500, 1,000, 2,500, 5,000 and 10,000 sessions, pausing at each stage to review errors and costs. Test session expiry, reconnects, a notice while clients are active, saves, reassignment, bulk import conflicts and restore procedures. Set measurable release limits with IT. Do not promise production capacity until the target workload passes. Maintain monitoring, backups, audit logging, access reviews, schema validation and data retention controls before handling real academic records.

[Firestore scaling](https://firebase.google.com/docs/firestore/real-time_queries_at_scale) · [Firestore quotas](https://firebase.google.com/docs/firestore/quotas) · [Authentication limits](https://firebase.google.com/docs/auth/limits) · [Security rules](https://firebase.google.com/docs/firestore/security/get-started)
