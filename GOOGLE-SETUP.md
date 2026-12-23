# ADSE Mentoring • University setup

[Public site](https://adse-mentoring.robedfairy256.chatgpt.site) · [Temporary preview](https://adse-mentoring.robedfairy256.chatgpt.site/?preview=1)

The public build runs in preview until a university operator deploys configured assets. Preview changes stay in memory. Use only non-sensitive files there. The university subdomain adse-mentoring.christuniversity.in would need approval and DNS changes by CHRIST IT. If the domain changes, update your browser origins and Firebase authorized domains as well.

## What changed

This version uses managed Firebase Authentication and Firestore for access control, assignments, portfolio records and announcements. Google Drive receives a personal backup after a student saves. There is no application server to operate. Google Picker is no longer required. Data from a previous Drive-only deployment is not automatically migrated. Old Drive shares must be reviewed and revoked separately. Do not enable real records without data processing approval.

## 1. University accounts and ownership

Have CHRIST IT approve the app, region, budget, retention and university domain names. Use a dedicated department Google Workspace account for ADMIN_EMAIL. Use separate staff and student domains with lower-case primary email addresses. The current defaults assume btech.christuniversity.in and christuniversity.in. If faculty and students share one domain, adapt the role model before enabling access.

## 2. Set up Google and Firebase in the same project

1. Create a department-owned project in [Firebase Console](https://console.firebase.google.com/), or add Firebase to the existing university Google Cloud project. Use the project selector at the top of Google Cloud to choose that exact project ID. Do not create a second Cloud project. Google Analytics is optional. For the first trial use an isolated staging project. Throughout this guide replace PROJECT_ID with the actual text ID found in Project settings → General.
2. In Firebase Project settings → General → Your apps, click the </> Web icon (or Add app → Web), enter ADSE Mentoring and click Register app. Skip the optional Hosting initialization wizard. In SDK setup and configuration choose Config. Copy the browser configuration fields apiKey, projectId and appId into FIREBASE_API_KEY, FIREBASE_PROJECT_ID and FIREBASE_APP_ID. The project ID here is the text ID. The app ID normally includes :web:. These replace the old Picker key and numeric project setting.
3. Choose Build → Authentication → Sign-in method. Enable Google only. Select the department support email. Add localhost for local testing and PROJECT_ID.web.app for Firebase Hosting under Settings → Authorized domains. Use a separate staging project for test data.
4. Choose Firestore Database → Create database. Choose Standard edition if asked. Use the (default) database in Native mode and start in production mode. Choose a university-approved region close to users. Keep access closed until you deploy the rules in step 4.
5. In the [Cloud Console](https://console.cloud.google.com/) enable the [Drive API](https://console.cloud.google.com/apis/library/drive.googleapis.com). Open [Google Auth Platform](https://console.cloud.google.com/auth/branding) and click Get started if prompted. Complete Branding, Audience and Contact Information with a monitored email, the app name ADSE Mentoring and the required audience. Use Internal if all users are in the same organization. Otherwise use External testing with named test accounts until consent, verification and IT requirements are complete.
6. Under Data Access → Add or remove scopes select the identity scopes (email and profile may appear as userinfo.email and userinfo.profile) and the per-file Drive scope. Save these scopes together, including openid, email, profile and https://www.googleapis.com/auth/drive.file. The app uses a shared consent flow for both domains. All roles are asked for Drive file access, but the app writes backups only for students. Ask IT to confirm consent policy and reduce the grant for staff before wider use.
7. In [Clients](https://console.cloud.google.com/auth/clients) edit the Web client associated with Firebase Google sign-in. Match the client ID in Firebase Authentication → Sign-in method → Google → Web SDK configuration. The client type should be Web application. If missing, check that you enabled Google and saved the provider in the same project. Use its client ID ending in .apps.googleusercontent.com for GOOGLE_CLIENT_ID. Keep any existing Firebase redirect URI. Add these Authorized JavaScript origins without trailing slashes or paths.

    http://localhost
    http://localhost:8203
    https://PROJECT_ID.web.app

Remove obsolete origins after migration. For deployment elsewhere add the exact new HTTPS origin. Restrict browser keys to approved origins and necessary Firebase services. Never enter a client secret, password or service account key in this project.

[Firebase setup](https://firebase.google.com/docs/web/setup) · [Google sign-in](https://firebase.google.com/docs/auth/web/google-signin) · [OAuth token model](https://developers.google.com/identity/oauth2/web/guides/use-token-model)

## 3. Build

Use a current supported Node 22 release (22.16 or later) and Python 3. In PowerShell in the extracted project folder containing package.json run

    npm.cmd ci --legacy-peer-deps
    if (!(Test-Path .env)) { Copy-Item .env.example .env }
    notepad .env

Save the file as .env without a .txt suffix. Fill all seven settings in .env. ADMIN_EMAIL is the actual primary address of the dedicated administrator, in a listed mentor domain. Write domains without @, separated by commas if necessary. Confirm both with CHRIST IT. Do not add other settings from the Firebase snippet. For existing installations replace earlier Picker settings.

    ADMIN_EMAIL=
    STUDENT_DOMAINS=btech.christuniversity.in
    MENTOR_DOMAINS=christuniversity.in
    GOOGLE_CLIENT_ID=
    FIREBASE_API_KEY=
    FIREBASE_PROJECT_ID=
    FIREBASE_APP_ID=

All seven fields will be visible in the browser. Save and close Notepad. In PowerShell run

    npm.cmd run production

This generates release/ assets and firestore.rules from rules.template. It validates basic configuration only. Editing a local file never changes the hosted site until redeployment.

## 4. Apply access rules and test

Have the project administrator review the generated firestore.rules file in an isolated staging project. Run the [Firebase emulator](https://firebase.google.com/docs/firestore/security/test-rules-emulator) to test allowed and denied cases before live deployment. In the Firebase console open Firestore Database → Rules, paste the generated rules, review and publish only to the intended dedicated database. This changes the database's entire ruleset. Alternatively use the Firebase CLI from the project directory with the correct project ID.

    npx.cmd --yes firebase-tools login
    npx.cmd --yes firebase-tools projects:list
    npx.cmd --yes firebase-tools deploy --only firestore:rules --project PROJECT_ID

Start the configured build locally from the same folder in a second terminal.

    python -m http.server 8203 --bind 127.0.0.1 --directory release

Open http://localhost:8203. If a mentor query requests an index, use the Firestore error link to create the requested index on the students collection. Test two students, two mentors, an unassigned user, a suspended user and the administrator. Verify cross-student reads, grade verification, faculty edits, admin-only notice writes and direct requests outside the UI are denied as appropriate. Test two devices editing the same record. Reassign a student and verify the old mentor loses future reads. Check existing copies and browser sessions separately.

## Enable the department completion report

Mentors open **My mentees** for each assigned student's percentage and pending checklist. Open a task to view its section. A pending mentor review counts as submitted until a revision is requested. Use Refresh after a student makes changes.

Administrators open **Allotments → Department completion**. This card averages each active student's displayed percentage with equal weight. It includes zero scores, ignores suspended accounts, and covers all pages regardless of the search filter. The up-to-date count is the number at 100%. Use Refresh scores after records change. Firestore triggers are asynchronous, so recent changes can take time to appear. The report withholds an average when the score count differs from the active roster count.

### Set up the managed functions before importing students

This addition uses [Firebase Functions](https://firebase.google.com/docs/functions/get-started) and [Firestore events](https://firebase.google.com/docs/functions/firestore-events). Deployment requires the Blaze plan and linked billing. Obtain university approval and set budget alerts before enabling it. There are no additional .env fields. Without this step the live mentor checklist works but the department summary will lack scores. The public preview computes the same report in memory.

1. Confirm the three triggers in functions/index.mjs use the approved region. The default is asia-south1 (Mumbai). For a different database location, select a compatible region with IT before deployment.
2. Run the production build and publish the updated Firestore rules as above. The admin can count up to 10,001 roster rows to enforce the report's 10,000-student cap. Mentors remain limited to their own active assignments.
3. From the repository root install the functions dependencies with Node 22 and deploy to the same dedicated project. Check the project ID before continuing.

    npm.cmd ci --prefix functions
    npx.cmd --yes firebase-tools deploy --only functions:rosterCompletion,functions:personalCompletion,functions:mentorCompletion --project PROJECT_ID

4. Test a new assignment, profile edit, mentor revision, suspension and reactivation. Each trigger recomputes the latest record in a transaction. The completionScores collection stores a numerical percentage per active student keyed by their roster email. Treat these IDs as personal data. Browsers cannot write this collection. The admin report requests [aggregates](https://firebase.google.com/docs/firestore/query-data/aggregation-queries) without downloading individual portfolios.
5. For a pre-existing roster only, an authorized operator can populate scores once using the Google Cloud CLI and Application Default Credentials with access to the target project. This reads roster and portfolio records and writes derived scores, incurring Firestore charges. The command verifies the project against .env and preserves assignments and suspension status. Skip it for a new project.

    gcloud auth application-default login
    node --env-file=.env functions/backfill.mjs PROJECT_ID

If counts stay out of sync, verify the functions are deployed, inspect their logs and check that the correct project's Firestore rules were published. Do not grant the admin general access to private portfolios to troubleshoot the report.

## Deploy with Firebase Hosting

In the dedicated staging project, verify the target site is empty or belongs to this application. The included firebase.json already points Hosting at release/. Skip firebase init. If you published rules in the console, run the login and projects:list commands above before deploying Hosting.

    npx.cmd --yes firebase-tools deploy --only hosting --project PROJECT_ID

Open the HTTPS address printed by the CLI, normally https://PROJECT_ID.web.app, without the preview query. The public preview on ChatGPT Sites remains separate. For a custom domain add its host to Firebase authorized domains and its HTTPS origin to the same OAuth client, then follow Hosting → Add custom domain with CHRIST IT. [Hosting guide](https://firebase.google.com/docs/hosting/quickstart)

Never serve the project root. Keep the configured build out of the public source repository. Rebuild and redeploy the rules and the website together whenever roles or domains change.

## 5. Operate the portal

- Sign in as the dedicated admin, then choose Import Excel. The first sheet must contain these seven headers in this order.

    Registration | Name | StudentEmail | MentorEmail | Semester | Section | Programme

- Use text for registration numbers, semester 1 to 8, no formulas and one row per student. Workbooks are limited to 3 MB and 10,000 rows. Use approved addresses only. The app checks the workbook before you confirm it.
- Existing student records are updated by email. Importing a student activates their account. Omitted users keep existing access. A suspended mentor must be restored before reuse. Monitor partial failures and reconcile completed batches before retrying. Avoid concurrent administrative changes during a bulk import.
- Use Mentors to add, suspend or restore faculty. Use Allotments to search by name, ID, student email or mentor email, reassign mentees and suspend or restore students.
- Announcements are in-app notices. A single post is distributed via a listener for the ten latest announcements. It does not send email or SMS.
- The first name comes from Google, with the roster as fallback. Only active accounts with the relevant assignment can access records. Student edits back up the student contribution file in their own Drive. Sessions and mentor decisions are in Firestore. Backups are not authoritative and may remain after suspension.
- The preview shows the first active student and up to 20 mentees after a temporary Excel import. The live system loads the signed-in student's record, paginates mentors at 20 mentees, and paginates administrators at 40 directory rows. The review count covers the current mentor page.

Only Academics has semester tabs. Projects, internships, co-curricular and extra-curricular records, meetings, attendance and discussions cover the full student history. Semester in the Excel roster sets the current academic term.

## Check the first student save

Start with synthetic data and approved test accounts. In separate browser profiles, sign in as the admin, import one assignment, then sign in as the assigned student. Save one career interest, check the percentage on Dashboard and sign in again to verify persistence. Look in Firestore → Data → personal for the student's document and in the student's Drive for ADSE-MyPortfolio-REGISTRATION.json. As mentor, open the assigned student and request a correction to a submitted record. Refresh the student dashboard to check the revision. Post a test announcement as admin and confirm both users receive it.

The score counts six profile fields, each past semester's result, a current result once added, and one mentoring meeting requested, scheduled or attended at any time. Pending submissions count. A requested revision remains incomplete until corrected. Optional activities only add tasks if flagged for revision. A score of 100% means all tracked tasks are complete. It does not certify accuracy, attendance or mentor approval.

### Troubleshooting

- Preview only after setup — check that you ran the production build, served release/ and removed ?preview=1.
- origin_mismatch — check the exact protocol, host and port under the OAuth web client. Save and allow changes to propagate.
- Access blocked — verify the consent audience, test users and organization restrictions with IT.
- No active assignment — check primary email, domain, roster and suspension status.
- Permission denied — verify the project, Google sign-in provider and published rules. Never switch to open database rules.
- Backup failed — confirm Drive API and drive.file consent. Sign in again and save an edit. Check both Firestore and Drive.

## 6. Capacity and release gate

One local synthetic Excel test validated 10,000 student rows with 500 mentors. This is not a concurrent sign-in or production load test. The browser bundle defers Firebase loading until configured. An initial student view reads one assignment, two record documents and up to ten recent announcements. At 10,000 fresh sessions that could mean 130,000 document reads before security-rule reads and retries. A single new announcement can generate 10,000 additional listener reads. The design therefore needs a quota and budget review. Avoid simultaneous first-time account creation from the same campus IP without advance coordination with Firebase.

Use isolated staging with approved synthetic identities. Measure browser sign-in, time to first usable dashboard, read/write delays, notice delivery, failed requests and quota responses. Warm up gradually at 100, 500, 1,000, 2,500, 5,000 and 10,000 sessions, pausing at each stage to review errors and costs. Test session expiry, reconnects, a notice while clients are active, saves, reassignment, bulk import conflicts and restore procedures. Set measurable release limits with IT. Do not promise production capacity until the target workload passes. Maintain monitoring, backups, audit logging, access reviews, schema validation and data retention controls before handling real academic records.

[Firestore scaling](https://firebase.google.com/docs/firestore/real-time_queries_at_scale) · [Firestore quotas](https://firebase.google.com/docs/firestore/quotas) · [Authentication limits](https://firebase.google.com/docs/auth/limits) · [Security rules](https://firebase.google.com/docs/firestore/security/get-started)
