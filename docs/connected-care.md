# Connected care pilot

See [the coordination update](coordination.md) for the patient briefing, clinician referrals, ASHA tools, district inventory, recovery exercises and optional Android signing.

Preview the [doctor queue](ui-redesign/connected-care/doctor.png), [availability form](ui-redesign/connected-care/openings.png), [patient booking](ui-redesign/connected-care/journey.png) and [walkthrough](ui-redesign/connected-care/demo.png) on a phone. These captures use fictional accounts.

## Register and verify a doctor

1. Open **Doctor login** from the home page or go to `/doctor/login`. Sign in with your own Sanjeevani account. New applicants can use [Doctor registration](ui-redesign/connected-care/doctor-registration.png) at `/doctor/register`. Signup creates a regular account. Doctor access is a separate permission.
2. On [the application form](ui-redesign/connected-care/doctor-application.png) at `/doctor`, enter the registered name, qualification, council, registration number and clinic. Review the consent statement and submit. Return here to check the decision. Applicants can correct and resubmit a rejected or revoked application.
3. A different administrator opens [Admin → Doctors](ui-redesign/connected-care/doctor-review.png) at `/admin?tab=doctors`. Use an individual administrator account. The shared demo accounts cannot apply or review. Match the applicant to the account holder independently. Verify the registered name, qualification and active registration with the issuing council. Check for duplicate applications, including spelling variations in the council name. Record the source or a check reference, omitting private documents, secret URLs and patient details. Both checks are required for approval. The app has no automatic registry connection.
4. Approval enables the workspace, clinician listing, video visits and one-use pass redemption. Only the registered name and facility appear alongside the account ID in the patient directory. Rejection and revocation require an explanation shown to the applicant. Decisions appear in the activity log. Keep any required evidence in your approved records system. The application stores the current review, and a resubmission replaces the previous details.
5. Under **Approved**, use **Revoke access** to remove a doctor. This removes unbooked openings and blocks future clinician requests, including signaling for active calls. It cannot recall shared information. Contact patients separately to coordinate existing bookings. Recheck credentials periodically.

Deploy the backend first. The database initializer creates `doctor_applications`. Existing `CARE_CLINICIAN_IDS` entries continue to work until explicitly revoked. Remove retired IDs from the environment before deleting their accounts. New approvals require no server changes. Use individual admin accounts and retire any shared demo credentials before processing real applications.

## Walk through a visit

The home screen offers **See Sanjeevani in action**, a fictional 90-second tour. For an interactive [four-role simulation](ui-redesign/connected-care/experience.png), open `/try`. Follow a single fictional visit through the patient, ASHA worker, doctor and administrator views. Neither demo creates appointments, messages or alerts.

1. Approve clinicians through **Admin → Doctors** after verification. Record the specialty and next review date after checking credentials. Renewal reminders require manual review. ASHA applicants use **Profile → Apply as an ASHA worker**. A different administrator verifies their identity and assignment, then approves or declines the application in [Admin → Operations](ui-redesign/connected-care/operations.png). Approval changes the role and requires signing in again. Manage directory access there too. Explicit decisions override the initial `CARE_STAFF_IDS` list. Never include shared demo accounts.
2. In **Profile → Doctor workspace** at `/doctor`, publish a 15-minute opening. The booking list and availability are server-backed. Opening a visit shows only information that the requester provided.
3. Patients can request a named worker through **Community**. The worker opens **Field diary → Patient requests** at `/field-inbox`, accepts and sends a visit outcome. In **Care journey → Notes**, the patient can review and edit the referral before booking. District work orders have a separate inbox and contain no patient details by design.
4. In **Care journey → Book** at `/journey`, select an opening, review the exact text and approve sharing. For a free-form time request the clinician must accept it. Appointments remain visible for seven days after the visit. A review request expires seven days after creation. Patients can remove requests or explicitly save a copy of returned notes in the family member’s local journal.
5. For video, both participants open the accepted appointment and start or join. Signaling requires the two accounts. The app retains the most recent offer and answer for up to three minutes of availability. Old rows are cleared on subsequent writes. No video recording is implemented. For networks requiring relays, configure `CARE_ICE_SERVERS` as a JSON array of WebRTC ICE server objects. Use scoped, short-lived relay credentials. Test on two real networks before rollout.
6. The clinician reviews and sends the final note, optional medication instructions and follow-up date. These are in-app messages. The app does not issue digitally signed prescriptions or connect to a pharmacy. AI drafts require explicit approval and the configured AI service. Review the original whenever a draft is used. No draft is sent automatically.
7. On **Health passport**, choose fields, then **One-use clinician pass**. The QR contains a short-lived link. The first signed-in verified clinician to redeem it can see the selected summary. The owner can revoke an unused pass and see recent views for 30 days under `/access`. This differs from the offline QR, which includes readable text. Revocation cannot recall copies.
8. **Privacy & devices** lists sessions issued since this release. Older tokens expire normally or can be revoked by signing out everywhere. Setting up an authenticator signs all devices out. Wait for the next code to sign back in. Preserve your authenticator backup. Keep the server refresh secret stable and private since it also protects enrollment secrets.

## Using the new screens

- In [Your week](ui-redesign/connected-care/personal-week.png) at `/mitra`, select an activity and review the seven daily counts. Review goals with the correct family member selected. Private file attachments require a protected journal. Keep a separate secure copy of important files.
- In **Doctor workspace → Availability**, set languages and leave. Resolve any booked visits that overlap leave. In **Care journey → Book**, the patient can choose history entries to share. Check any dictated text before sending. Browser speech services can process audio remotely.
- Open [Visits](ui-redesign/connected-care/waiting-room.png) at `/journey?tab=queue`. Patients can change to an available time with the same doctor or cancel before the start. Moving a visit updates its existing active appointment reminder. Check-in opens 30 minutes before the visit. The wait estimate uses 15 minutes per person ahead. Actual start times can vary.
- In **Notes → Consultation document**, print or save a reviewed note over HTTPS. The QR checks a reference against the unexpired server record and returns the original author and date. Anyone with the QR can check this information. The check cannot detect edits made to the printed text. Treat notes as unsigned.
- Opening **SOS 108** displays contact options. Location sharing and requesting a server alert require separate actions. A recorded alert does not establish delivery or a response. Use demo routing and synthetic contacts during testing.

## Field and district use

- **Route** stores household codes and ordered daily stops in the current local journal. It supplies no directions or travel estimates. Camp attendance records also support individual follow-up dates.
- In the [maternal and child register](ui-redesign/connected-care/register.png) at `/asha?tab=register`, choose a household from Route. Copy planned visits and dates from an approved care plan. Check daily priorities and request supervisor help when needed. Household QR codes contain a readable local identifier. Use pseudonymous codes and keep the QR private. The corresponding unlocked diary must be available on the device.
- Enable passphrase protection in **Care settings**. Optional automatic field sync runs while the unlocked diary is open. Reconnecting also triggers a retry. If a device and server copy disagree, compare them before saving a separate visit. Neither visit is silently overwritten.
- **Reports** combines the selected period with current ASHA coverage and the latest field requests. A threshold is a local visual flag. Map positions come from the existing registry. Unmapped villages remain in the selector. The monthly export uses the last complete UTC calendar month and is calculated on request.
- Voice commands in **Voice menu** use installed on-device recognition where supported. Pack installation depends on the browser or Android speech service. Garhwali reply selection uses Hindi speech recognition. Network type and response timing are device estimates.

## Operations

Back up the database and test recovery before rollout. Install the updated backend dependencies. Startup creates session, factor, team settings and leave tables through the existing SQLAlchemy initializer. Existing clinic items remain in the community table. Use separate secrets for each environment. Validate API and frontend together in staging, then release the API and matching frontend together.

**Production sign-in** requires an authenticator for administrators, ASHA workers and recognized doctors when `APP_ENV=production`. The shared demo logins are disabled. Before switching over, confirm that individual administrator accounts have working passwords, authenticator backups and a tested recovery procedure. Enroll via **Privacy & devices** at `/access`. Test enrollment, sign-out, the next sign-in and access to each workspace with synthetic accounts. Confirm that an ordinary patient can still book without staff permissions.

**Operations** shows metrics from the current API process. They reset on restart and vary across workers. The latency sample covers recent requests. Repeated failed password attempts flag accounts for review. `CARE_COST_PER_MILLION_INR` gives a blended estimate only for responses with token counts. Use provider records for billing.

**Monthly reports** cover the previous complete UTC month. Download an aggregate PDF or Excel workbook under District or run `python -m scripts.monthly_report /private/reports` from the backend directory to create both. The optional `ops/sanjeevani-monthly.service` and timer need a private writable report directory, a service account and the correct environment file. Review retention and access before enabling either schedule.

**Backup status** reads modification times of `snapshot.ok` and `restore.ok` in `CARE_BACKUP_STATUS_DIR`. Give the worker write access and the API read-only access to that directory. Keep archives and keys elsewhere. The timestamps alone cannot establish recoverability.

The optional systemd units in `ops` run a daily encrypted snapshot on a separate worker. Adapt the paths and service account to a private host. Supply `DATABASE_URL` and a separate `CARE_BACKUP_KEY` generated with Fernet in a restricted environment file. Keep an independent copy of the key. Provision a persistent private output directory with space for the retention period. Snapshots are held in memory and require enough RAM for the archive and ciphertext. PostgreSQL needs compatible pg_dump and pg_restore tools. From the backend folder, use the following commands with test data first.

```sh
python -m scripts.care_backup /private/backups
python -m scripts.care_backup /private/backups --verify ARCHIVE --restore-to NEW_FILE
```

Recovery refuses to overwrite a file. Inspect the restored SQLite copy or load a PostgreSQL dump into an isolated scratch database. The backup excludes device journals, external storage and AI provider records. A scheduled worker, retention policy, remote destination, backup alerts and a production recovery exercise must be configured by the operator.

## Android

Use Node 24, JDK 21 and Android SDK 36. Install dependencies with `npm ci --prefix frontend` and `npm ci --prefix mobile`. Set `VITE_API_BASE_URL` to a trusted HTTPS API before `npm run sync --prefix mobile`. The default is the project's public API. Build from `mobile/android` with `gradlew.bat assembleDebug` on Windows or `bash gradlew assembleDebug` on Linux. The manual GitHub Actions workflow also builds a debug APK. No release keystore or store submission is included. Check camera, microphone teardown, Android back navigation, device locking and airplane-mode behavior on hardware.

The manual workflow runs unit tests and release lint, then uploads a debug APK and an unsigned release bundle. Run `gradlew.bat connectedDebugAndroidTest` with an emulator or a connected test device to check the packaged web entry point and backup flag. Test a call between two physical devices on different networks, including a switch to audio only, interruption, reconnection and ending the call. Sign any distribution build separately.

## Evaluation boundaries

The photo workflow measures image properties and rejects unsuitable regions. It cannot diagnose illness. To compare paired observations in the same units, run `python -m scripts.photo_repeatability measurements.csv` with the header `method,device_group,first,repeat,reference`. Use only approved de-identified group labels and measurements. The output summarizes repeat differences and errors. Clinical validity requires separate clinician-led evaluation with representative data and approved reference measurements. A successful software test cannot establish clinical accuracy.
