# ADSE Mentoring • CHRIST Kengeri

[Website](https://adse-mentoring.robedfairy256.chatgpt.site) · [Role preview](https://adse-mentoring.robedfairy256.chatgpt.site/?preview=1) · [Google and Firebase deployment guide](GOOGLE-SETUP.md)

Students can import marks cards and track eight semesters of academic work, activities and mentoring. Mentors review assigned student records and attendance. The administrator manages the roster, faculty access, assignments and in-app notices. The shared service uses Firebase Authentication and Cloud Firestore. Students retain a personal Drive backup.

The checked-in build uses temporary preview records. It never loads the cloud module in preview mode. Do not use real student records in preview. From this folder, run python -m http.server 8203 --bind 127.0.0.1 --directory dist and open http://localhost:8203/?preview=1.

The previous Drive-only setup has changed. Read GOOGLE-SETUP.md before deployment. Use Node 22.16+, npm ci --legacy-peer-deps and npm run build for a local build. The student dashboard tracks record completion and links to each unfinished task. Mentors see pending tasks for each assigned student. Admins see the department average under Allotments. Deploy the three managed Firebase functions and updated rules in GOOGLE-SETUP.md to populate live scores (Blaze billing required). Run node --test completion.test.mjs score-sync.test.mjs to check the score. The preview build always uses .env.example. With the complete .env file, npm run production creates release/ for Firebase Hosting and firestore.rules for a dedicated Firebase project. Neither production credentials nor live user data are included.

A synthetic 10,000-row Excel validation passed locally. Live university authentication, Firestore permissions and simultaneous access by 10,000 users require independent staging tests.

The marks-card parser was checked against one text-based Semester I statement. Review all imported values, especially scans, grade-only courses and backlogs.

Campus [photo](https://bkc.christuniversity.in/uploads/homecontent/banner/campus_footer_20250626045836..webp) and [CHRIST logo](https://bkc.christuniversity.in/images/logo.png) from the university. The department emblem was supplied by the project owner.
