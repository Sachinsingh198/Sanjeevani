# Sanjeevani coordination update

The [mobile tour](ui-redesign/coordination/experience.png) at `/try` uses a fictional visit. Play or pause the guided sequence, or choose a role to inspect its part in the visit. The tour never sends an actual request.

## Patients and families

- Open [Today’s briefing](ui-redesign/coordination/personal-week.png) on `/mitra`. It uses the selected member’s appointments, reminder times, pending referral decisions, check-ins and medicine inventory. The AI option sends the editable text to the configured provider only when requested. Remove identifiers first. The original schedule is authoritative.
- **Family overview** opens each member’s visits and history. History supports text, event and month filters. The passport can include selected journal measurements and saved visit notes. Anyone with the readable offline QR can see all selected text.
- **Reports** and **Medicine cabinet** use the existing server document reader. Allow upload only with permission. Check each proposed field against the original. Enter expiry manually. The reader can miss text or misread dates and numbers. It cannot authenticate products or identify loose pills.
- In **Care settings**, enable the floating shortcut, or press **Alt + V** on supported pages. The shortcut stays out of calls, screening and exercise views. On-device recognition requires a compatible language pack. Garhwali mode continues to use Hindi recognition. Browser dictation labeled as online can send audio to a speech provider.
- On supported devices, say an option number while booking, then review and confirm. In the cabinet, try “tomorrow 6 PM” or “कल 18:30” before checking and saving the reminder. Voice input alone cannot submit a booking or reminder.
- **Anatomy guide** shows schematic organ locations, separate from symptom entry. Educational material links to the NIH pages on the [heart](https://www.nhlbi.nih.gov/health/heart), [lungs](https://www.nhlbi.nih.gov/health/lungs) and [kidneys](https://www.niddk.nih.gov/health-information/kidney-disease/kidneys-how-they-work). Yoga tracking measures a two-dimensional view. Photograph metrics describe the selected crop. Neither feature has clinical validation.

## Clinicians

1. Open an accepted visit and choose **Focus on this visit**. Review only the shared history, use video or audio, and prepare a draft. The templates contain no preset medications or doses. Check the complete text and follow-up date before sending.
2. In **Completed**, choose **Suggest another doctor**. Select another verified clinician and write the exact proposed message. The patient can decline, or approve that specific proposal in **Care journey → Notes**.
3. Approval creates a new seven-day review for the selected clinician. Only the referral message is copied. A patient can remove that review separately. The original review and any independently saved copies remain separate. Neither doctor has general access to the patient’s journal.
4. **Follow-ups** lists suggested dates while the original visits remain shared. Arrange later follow-up through the clinic’s approved records system.

## Field and district teams

- Under **Route**, register household codes. Protect the journal, then use **Household map & stop order** to pin agreed meeting points. The first unvisited stop stays fixed. For three or more remaining stops, the suggested order uses straight-line proximity. Check roads and terrain before applying it. Coordinates stay in the encrypted device journal.
- [Field kit](ui-redesign/coordination/supplies.png) at `/asha?tab=kit` tracks supplies and manual urgent referral updates. Confirm transfers separately. This log cannot dispatch transport. The monthly CSV counts visits in the current diary. Existing visit auto-sync requires an unlocked diary.
- [District](ui-redesign/coordination/district.png) at `/admin?tab=district` compares two seven-day intervals of synced field visits. The review threshold is a device preference. A rise can reflect delayed uploads. Doctor workload covers unexpired requests, and worker totals cover visits synced in the past 30 days. Facility supplies are manually maintained. They are separate from worker stock.
- The previous complete UTC month is available in PDF and Excel. Exports contain aggregate counts. The [dark mobile preview](ui-redesign/coordination/district-dark.png) uses fictional data.

## Rollout and verification

1. Install the updated backend dependencies including XlsxWriter. Take a backup and run the new API and frontend together in staging. The existing startup initializer creates the `facility_resources` table. Check the individual staff accounts and authenticator requirements in [the pilot guide](connected-care.md).
2. On a dedicated worker, install the backup, monthly report and recovery service/timer pairs from `ops`. Adjust service accounts, protected environment files and paths before enabling them. Keep archives on persistent private storage. Provide a separately retained recovery key, off-host replication, monitoring and retention suited to the deployment. The worker needs space for a scratch copy during SQLite recovery.
3. Run `python -m scripts.recovery_check /private/backups` against the archive directory. The weekly job rejects missing or stale archives and verifies decryption. For SQLite it restores into a temporary directory, checks integrity and opens the user and care tables. For PostgreSQL it checks the archive with pg_restore. A full PostgreSQL restore into a separate test database remains an operator exercise. Neither path writes to the live database.
4. The manual Android workflow can sign a release bundle from main using the protected `android-release` environment. Supply `ANDROID_UPLOAD_STORE_BASE64`, `ANDROID_STORE_PASSWORD`, `ANDROID_KEY_ALIAS` and `ANDROID_KEY_PASSWORD` as environment secrets. Enable `sign_bundle` only with the correct upload key. The workflow uploads build artifacts without submitting them to an app store. Verify the package and version code before distribution.
5. Run `npm run test:browser -- chrome` in the frontend after building. Browser tests use simulated APIs and camera streams. Verify microphone permissions, offline language packs, call termination, camera positioning, airplane-mode retry and screen locking on actual devices before release.
