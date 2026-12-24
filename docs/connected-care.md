# Connected care pilot

Preview the [doctor queue](ui-redesign/connected-care/doctor.png), [availability form](ui-redesign/connected-care/openings.png), [patient booking](ui-redesign/connected-care/journey.png) and [walkthrough](ui-redesign/connected-care/demo.png) on a phone. These captures use fictional accounts.

## Walk through a visit

The home screen offers **See Sanjeevani in action**, a fictional 90-second tour. It does not create appointments, messages or alerts. The individual steps can be opened manually.

1. Assign accounts only after confirming identity and credentials outside the app. Set `CARE_CLINICIAN_IDS` to the comma-separated numeric IDs of verified clinicians. Set `CARE_STAFF_IDS` for approved ASHA workers and directory reviewers. Restart after changes. Never include shared demo accounts.
2. In **Profile → Doctor workspace** at `/doctor`, publish a 15-minute opening. The booking list and availability are server-backed. Opening a visit shows only information that the requester provided.
3. Patients can request a named worker through **Community**. The worker opens **Field diary → Patient requests** at `/field-inbox`, accepts and sends a visit outcome. In **Care journey → Notes**, the patient can review and edit the referral before booking. District work orders have a separate inbox and contain no patient details by design.
4. In **Care journey → Book** at `/journey`, select an opening, review the exact text and approve sharing. For a free-form time request the clinician must accept it. Appointments remain visible for seven days after the visit. A review request expires seven days after creation. Patients can remove requests or explicitly save a copy of returned notes in the family member’s local journal.
5. For video, both participants open the accepted appointment and start or join. Signaling requires the two accounts. The app retains the most recent offer and answer for up to three minutes of availability. Old rows are cleared on subsequent writes. No video recording is implemented. For networks requiring relays, configure `CARE_ICE_SERVERS` as a JSON array of WebRTC ICE server objects. Use scoped, short-lived relay credentials. Test on two real networks before rollout.
6. The clinician reviews and sends the final note, optional medication instructions and follow-up date. These are in-app messages. The app does not issue digitally signed prescriptions or connect to a pharmacy. AI drafts require explicit approval and the configured AI service. Review the original whenever a draft is used. No draft is sent automatically.
7. On **Health passport**, choose fields, then **One-use clinician pass**. The QR contains a short-lived link. The first signed-in verified clinician to redeem it can see the selected summary. The owner can revoke an unused pass and see recent views for 30 days under `/access`. This differs from the offline QR, which includes readable text. Revocation cannot recall copies.
8. **Privacy & devices** lists sessions issued since this release. Older tokens expire normally or can be revoked by signing out everywhere. Setting up an authenticator signs all devices out. Wait for the next code to sign back in. Preserve your authenticator backup. Keep the server refresh secret stable and private since it also protects enrollment secrets.

## Field and district use

- **Route** stores household codes and ordered daily stops in the current local journal. It supplies no directions or travel estimates. Camp attendance records also support individual follow-up dates.
- Enable passphrase protection in **Care settings**. Optional automatic field sync runs while the unlocked diary is open. Reconnecting also triggers a retry. If a device and server copy disagree, compare them before saving a separate visit. Neither visit is silently overwritten.
- **Reports** combines the selected period with current ASHA coverage and the latest field requests. A threshold is a local visual flag. Map positions come from the existing registry. Unmapped villages remain in the selector. The monthly export uses the last complete UTC calendar month and is calculated on request.
- Voice commands in **Voice menu** use installed on-device recognition where supported. Pack installation depends on the browser or Android speech service. Garhwali reply selection uses Hindi speech recognition. Network type and response timing are device estimates.

## Operations

Install the updated backend dependencies and launch the API first. Startup creates the session and factor tables through the existing SQLAlchemy initializer. Existing clinic items remain in the community table. Use separate secrets for each environment. Test with synthetic accounts before inviting any patients.

The optional systemd units in `ops` run a daily encrypted snapshot on a separate worker. Adapt the paths and service account to a private host. Supply `DATABASE_URL` and a separate `CARE_BACKUP_KEY` generated with Fernet in a restricted environment file. Keep an independent copy of the key. Provision a persistent private output directory with space for the retention period. Snapshots are held in memory and require enough RAM for the archive and ciphertext. PostgreSQL needs compatible pg_dump and pg_restore tools. From the backend folder, use the following commands with test data first.

```sh
python -m scripts.care_backup /private/backups
python -m scripts.care_backup /private/backups --verify ARCHIVE --restore-to NEW_FILE
```

Recovery refuses to overwrite a file. Inspect the restored SQLite copy or load a PostgreSQL dump into an isolated scratch database. The backup excludes device journals, external storage and AI provider records. A scheduled worker, retention policy, remote destination, backup alerts and a production recovery exercise must be configured by the operator.

## Android

Use Node 24, JDK 21 and Android SDK 36. Install dependencies with `npm ci --prefix frontend` and `npm ci --prefix mobile`. Set `VITE_API_BASE_URL` to a trusted HTTPS API before `npm run sync --prefix mobile`. The default is the project's public API. Build from `mobile/android` with `gradlew.bat assembleDebug` on Windows or `bash gradlew assembleDebug` on Linux. The manual GitHub Actions workflow also builds a debug APK. No release keystore or store submission is included. Check camera, microphone teardown, Android back navigation, device locking and airplane-mode behavior on hardware.

## Evaluation boundaries

The photo workflow measures image properties and rejects unsuitable regions. It cannot diagnose illness. To compare paired observations in the same units, run `python -m scripts.photo_repeatability measurements.csv` with the header `method,device_group,first,repeat,reference`. Use only approved de-identified group labels and measurements. The output summarizes repeat differences and errors. Clinical validity requires separate clinician-led evaluation with representative data and approved reference measurements. A successful software test cannot establish clinical accuracy.
