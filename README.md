# CHRIST Kengeri • ADSE Mentoring

## What is ready

This is a static browser application. Google supplies identity and Drive storage. No custom application server or Firebase is used. University sign-in stays disabled until configured. Choose Explore preview or open /?preview=1 to explore Student, Mentor and Admin views using a blank, temporary record. Changes carry across roles and clear on reload or exit. Preview mode does not connect to Google Drive or share roster data. The private preview is owner-only. Use a university-approved HTTPS origin accessible to students for rollout.

## Configure Google

1. Ask the CHRIST Workspace administrator to authorize this application and confirm the student and faculty domains. Use a stable university-owned admin account. Do not use a student password or service account key.
2. In https://console.cloud.google.com/ create an organization project and enable Google Drive API and Google Picker API. Configure Google Auth Platform branding, audience and data access. Prefer an Internal audience if all participating domains belong to the same Workspace organization. Request openid, email and https://www.googleapis.com/auth/drive.file only. If multiple organizations participate, check Workspace policies, audience and review requirements with IT.
3. Create a Web application OAuth client. Add each exact JavaScript origin, including scheme and port. For local testing use http://localhost:8203. For the private preview use https://mentor-hub-study-k7v3.robedfairy256.chatgpt.site only if you plan to rebuild and redeploy there. Add the approved university origin before rollout.
4. Create a browser API key, restrict by HTTP referrer to the approved origins with /* and restrict the API to Google Picker API. Use the numeric project number for GOOGLE_PROJECT_NUMBER.
5. Copy .env.example to .env in the package root and edit .env. Set ADMIN_EMAIL to the actual department account. Check STUDENT_DOMAINS and MENTOR_DOMAINS, comma separated without @. Set GOOGLE_CLIENT_ID, GOOGLE_PROJECT_NUMBER and GOOGLE_API_KEY. These six values are browser-visible after building. Never enter a client secret, Google password, private key or refresh token.
6. Use Node 22.16 or newer. Run npm install --legacy-peer-deps and npm run production from the extracted folder. Run python -m http.server 8203 --bind 127.0.0.1 --directory dist to test at http://localhost:8203. Deploy only dist/ at the root of an HTTPS static host. Serve .mjs as JavaScript and .traineddata.gz as a gzip file without automatic decompression. Allow Google identity and Picker popups. Rebuild and redeploy after changing .env. Editing a downloaded file does not change the private preview.

Official references
- https://developers.google.com/identity/oauth2/web/guides/use-token-model
- https://developers.google.com/workspace/drive/picker/guides/sample
- https://developers.google.com/workspace/drive/api/guides/api-specific-auth
- https://developers.google.com/workspace/drive/api/guides/manage-sharing

## Roster and records

Sign in as the administrator and upload a trusted .xlsx file. Use the first sheet and the following exact headers in order.

Registration | Name | StudentEmail | MentorEmail | Semester | Section | Programme

Use one student per row, registration numbers as text, semester 1 through 8 and no formulas. Use separate accounts for each role. The workbook is parsed locally. Review assignments before confirming sharing. Synchronization is a manual upsert on each upload. It does not watch the spreadsheet. New rows create files. A repeated upload updates roster fields. Missing rows do not revoke access. Identity or mentor conflicts stop import. Handle reassignment and offboarding with university IT in Drive, including revoking old permissions on all three files and updating the access record before reimport. A failed batch can leave partial files or grants. Inspect Drive before retrying.

The administrator owns three files per registration. ADSE-Access contains the roster identity, references and announcements. ADSE-Student holds submissions and requests. ADSE-Mentor holds decisions, attendance and faculty messages. Students and mentors can read all three of their assigned files. Each can edit only their own contribution file under normal Drive permissions. Students also receive a personal ADSE-MyPortfolio copy of their submissions in My Drive after saving. The copy is not the authoritative shared record. No email notifications are sent by the importer.

On first use select all three shared files with Google Picker. Mentors select all three per assigned student. Use Drive files for additional assignments and Refresh to fetch changes. Sign out on shared computers. Tokens are held in memory and expiry returns you to sign-in. Sign-out does not revoke existing Drive access.

## Before real student use

Test with approved non-sensitive accounts for all roles, including an unassigned account, two students, a reassigned mentor, expired tokens, denied sharing, duplicate uploads and concurrent edits. Verify that each account can access only its permitted files in Drive itself. Only use administrator-managed accounts and restrictive sharing policies. Drive users with edit rights can modify their files outside this interface. This build does not supply centralized auditing, transactional sync, automated revocation, background sync or protection against malformed records edited outside the app. Do not use it as an official grade or attendance authority without an institutional access, privacy and integrity review.

Marks-card parsing is local and was checked against one CHRIST Semester I text PDF. Check total marks, credits, grade-only courses, subject names and backlogs before submission. Scans and other layouts need additional testing. Later CGPA must be supplied if absent. Only reviewed values are saved. No source PDF, real roster, user passwords or example students are included.

Campus photograph and logo from https://bkc.christuniversity.in/uploads/homecontent/banner/campus_footer_20250626045836..webp and https://bkc.christuniversity.in/images/logo.png. The ADSE emblem was supplied by the project owner. Confirm university branding approval before rollout.


