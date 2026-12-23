# ADSE Mentoring • Google Cloud setup

Use test accounts and non-sensitive records for the first run. The app uses a Google OAuth browser token, Drive API and Google Picker. No custom server, service account or OAuth client secret is needed. The private preview is owner-only. For university use, choose an approved HTTPS host accessible to faculty and students.

## 1. Decide who owns the project

Use a stable university-managed Google Workspace account as the department administrator. It owns the shared student files. Keep it separate from all student and mentor accounts. Ask CHRIST IT to confirm the domain suffixes and whether students and mentors are in the same Google Workspace organization. If you cannot create a Cloud project under the organization, ask IT to create one for you.

## 2. Create a Google Cloud project

1. Open [Google Cloud Console](https://console.cloud.google.com/projectcreate). Select the CHRIST organization if available.
2. Name the project ADSE Mentoring. Click Create. Select the new project in the top project selector.
3. Open [Dashboard](https://console.cloud.google.com/home/dashboard). In Project info, copy the numeric **Project number** into GOOGLE_PROJECT_NUMBER. The text Project ID is a different value.
4. Enable [Google Drive API](https://console.cloud.google.com/apis/library/drive.googleapis.com) and [Google Picker API](https://console.cloud.google.com/apis/library/picker.googleapis.com) in that same project.

## 3. Configure consent

1. Open [Google Auth Platform → Branding](https://console.cloud.google.com/auth/branding). Choose Get started if prompted. Enter ADSE Mentoring, a monitored support email and developer contact email.
2. Under Audience, choose Internal if the project and every participating account belong to the same Workspace organization. Otherwise use External in Testing and explicitly add the admin, mentor and student test accounts under Audience → Test users. Your Workspace administrator may need to approve the client. Verify production requirements with IT before enabling wider access.
3. Under Data Access → Add or remove scopes, select openid, https://www.googleapis.com/auth/userinfo.email and https://www.googleapis.com/auth/drive.file. The app requests email as the shorthand for userinfo.email. Save. No unrestricted Drive scope is required.

[Consent screen documentation](https://developers.google.com/workspace/guides/configure-oauth-consent) · [Drive scope reference](https://developers.google.com/workspace/drive/api/guides/api-specific-auth)

## 4. Get the OAuth client ID

Open [Clients](https://console.cloud.google.com/auth/clients) → Create client → Web application. Name it ADSE Mentoring Web. Under Authorized JavaScript origins, add each of the two local entries on its own line.

    http://localhost
    http://localhost:8203

Add the exact HTTPS origin of your real deployment once selected. Omit paths, query strings, wildcards and trailing slashes. This app uses a popup token flow. Leave Authorized redirect URIs empty. Click Create. Copy the Client ID ending in .apps.googleusercontent.com to GOOGLE_CLIENT_ID. Keep any client secret out of the website and Git.

[Google browser client guide](https://developers.google.com/identity/gsi/web/guides/get-google-api-clientid)

## 5. Create a restricted browser key

Open [APIs & Services → Credentials](https://console.cloud.google.com/apis/credentials) → Create credentials → API key. Edit the key. Under Application restrictions, select Websites. For local testing allow http://localhost:8203/* and for deployment allow only the precise production site with /*. Prefer separate test and production keys. Under API restrictions choose Restrict key and select Google Picker API. The app sends the key to Picker only. Its direct Drive calls use an OAuth access token. Save and copy the key to GOOGLE_API_KEY.

[Google Picker setup](https://developers.google.com/workspace/drive/picker/guides/web-picker)

## 6. Run locally

Use Node 22.16 or newer and Python 3. In PowerShell, open the project folder containing package.json. For a fresh clone, run these commands.

    npm.cmd ci --legacy-peer-deps
    if (!(Test-Path .env)) { Copy-Item .env.example .env }
    notepad .env

Fill the four blank values. Verify the two domain defaults. Use comma-separated domains without @. None of these fields can store secrets. All six are inserted into the browser bundle.

    ADMIN_EMAIL=
    STUDENT_DOMAINS=btech.christuniversity.in
    MENTOR_DOMAINS=christuniversity.in
    GOOGLE_CLIENT_ID=
    GOOGLE_PROJECT_NUMBER=
    GOOGLE_API_KEY=

Save, then run the following commands.

    npm.cmd run production
    python -m http.server 8203 --bind 127.0.0.1 --directory dist

Visit http://localhost:8203 in Chrome. Use localhost consistently. Keep the terminal open. Press Ctrl+C to stop the local server. The production build checks for empty fields. It cannot validate ownership, permissions or Google settings. Rebuild after each change. Deploy only dist/ at the web root. Never upload .env or the client secret. The production command rewrites tracked dist/app.js, so avoid committing a locally configured bundle with a development key. Changing .env on your computer does not update an existing hosted preview.

## 7. Test sign-in and synchronization

1. Sign in with ADMIN_EMAIL and a trusted, non-sensitive .xlsx roster. Use the headers in README.md. Confirm the accounts are distinct and all are authorized for testing.
2. After sync, open Drive and inspect the sharing panel for all three files. Only the administrator should own them. The student and assigned mentor should have viewer access to Access. The student should edit Student, the mentor should edit Mentor, and the other party should be a viewer. Confirm there is no public, domain-wide or unintended access.
3. In separate browser profiles, sign in as student and mentor. Choose Drive files and select all three ADSE files shared with each account. Mentors repeat this for their students. Sign in again if an access token expires.
4. Save a non-sensitive student update. Check that ADSE-MyPortfolio is created in the student's own Drive. Refresh the mentor view, review the submission, then refresh the student view. The app refreshes on demand. There is no live background sync.
5. Test an unassigned account and a second student. Check that each account has access only to intended records in Drive and in the app. Record failures before considering rollout.

## Troubleshooting

- Sign-in disabled means at least one setting is empty or the browser bundle was not rebuilt.
- An origin mismatch usually means the protocol, host or port is different. Check the selected OAuth client and reload after Google applies changes.
- Access blocked may mean an account is outside the organization, missing from Test users or restricted by Workspace policy.
- For a Picker 403, check the numeric project number, enabled APIs, project consistency, allowed referrers and key restrictions.
- If no files appear, check the administrator's sharing panel and choose all three files in Picker. If sync stops midway, inspect sharing and existing files before retrying.

## Release decision

Keep real student records out until a controlled pilot and university review are complete. Uploaded files are parsed in the browser. Reviewed data is shared through Drive. Drive permissions determine access, and editors can modify their contribution file outside this interface. Roster omissions do not revoke access. Conflicting assignments require manual resolution. Bulk operations can partially complete, and the app has no centralized audit trail. Agree on revocation, retention, recovery, incident handling and documented access tests with IT before rollout.

[Google Drive permissions](https://developers.google.com/workspace/drive/api/guides/manage-sharing) · [Google OAuth token model](https://developers.google.com/identity/oauth2/web/guides/use-token-model)

