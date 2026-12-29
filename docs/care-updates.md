# Care updates and rollout guide

## A day with Sanjeevani

1. Select the family member on **Today**. **Listen** reads the briefing on demand using a matching local voice first. When no matching voice is available, online reading asks permission to send the briefing to the speech service. Shared phone mode hides reminder titles and omits the name from the greeting.
2. Open **Saathi diary** to review the week's activity and save a check-in. Type, use on-device dictation where supported, or use browser dictation, which can transmit audio. Review the text before saving. A diary entry stays in this member's device journal until someone explicitly shares or exports it.
3. Open **Care journey → Timeline** to see next steps and filter the history by journal, ASHA or doctor. Each entry links to the relevant workspace. Shared records can expire. Keep a local copy of important visit notes before they expire.
4. Use **Find care** to search this member's medicines, journal, vault filenames and available appointments. Type at least two characters. Use the voice search only for tool names. **All alerts** groups items by time and shows reminder counts across the household.
5. **Simple mode** enlarges controls and keeps the briefing accessible. Pins take priority over suggestions based on recorded activity. Low data mode in **Preferences** also skips 3D scenes and yoga camera tracking. The installed web app may still cache application code.

## Reminders and availability

- In the medicine cabinet, the estimate divides current stock by average daily logged consumption from the first recent use through today. It requires use on three distinct days in the last 14 calendar days. Gaps in logging can overstate remaining supply. Check the pack and actual quantity. The estimate never changes medication instructions.
- Choose **Add account alert** to set a one-time reminder. The suggested time is 9 am local time, three days before estimated depletion or 30 days before a medicine or document expires. If that time has passed, tomorrow at 9 am is offered only if it precedes the date. The button displays the actual time. Alerts stay fixed after confirmation. Cancel and re-add to change the time. Document alerts appear in **Today → Document vault**.
- Moving a visit moves an existing active one-time appointment reminder. Cancelling removes it. Reconnect to refresh other devices. A disconnected device can have stale information.
- **Care journey → Book → Waiting list** watches one doctor per member for 30 days on this device. Today, Alerts and Book check availability while visible and online. Optional browser notices require permission and browser support. A matched time is open to others until booked.
- In **Offline pack**, select Hindi or English and opt into the three recorded prompts. Verify the downloaded count. These are reusable spoken instructions. Reading personal content offline requires an installed local voice. Use **Voice menu** to set up on-device recognition where supported.

## Sharing and changing phones

Use **Family overview → Caregiver dashboard**. Choose individual recorded updates, reminders or accepted appointments, verify the recipient's account ID and review the exact preview. A seven-day snapshot is sent to that account. Later changes require a new share. **Revoke access** removes in-app access. Recipients can retain copies.

Open **Preferences → Encrypted backup** for each member. Set a separate backup passphrase and download the file to private storage. It includes the entire device journal, including private notes, documents and any local field records. Keep the passphrase separately. Neither password can be recovered. Server reminders, account credentials and consultation history outside the journal are excluded.

On the new device, sign in with the same account, select the same member and protect the empty journal. Choose the backup and enter its original backup passphrase. Confirm the member name. Restore refuses to replace existing records. Verify restored entries before retiring an old device. Avoid recording or syncing the same field visit from both devices.

## Field work and district reporting

- Publish coordinates and verified information through **Community**. Road entries can be marked closed. Facility supply descriptions are manual public statements. Exact internal resource counts remain in the admin view. **Nearby → Village map** toggles facility, road and camp markers. Entries without coordinates remain in lists. Save a fresh public directory through **Offline pack** before losing connectivity.
- Mark difficult or inaccessible pins in the protected route planner. A local household code can link a visit and its follow-up to a stop. The code stays on the device. A matching closure or inaccessible pin pauses route suggestions. Other advisories and difficult terrain each double the straight-line distance used for ordering. The first pending stop remains fixed, followed by due linked visits. Verify routes locally. The map cannot determine whether a path is safe or passable.
- In **District**, compare two seven-day intervals by upload date or device-recorded visit date. Missing visit times are excluded from the latter. Delays count uploads at least 24 hours after a recorded visit. Public pins use exact normalized village or facility names. The admin map presents trends only when each interval has at least five records. The charts measure activity, not disease prevalence.

## Deployment and checks

Upgrade the backend first. The database initializer adds a nullable offline turn identifier and a unique index to the consultations table. Allow the schema upgrade to finish before serving traffic. Older clients can still upload queued consultations. Refresh the web app after upgrading the backend so it can acknowledge each turn separately.

During a database outage the server keeps using the configured database. Retry failed saves after recovery. Local SQLite installations still work with an explicit SQLite URL. If a previous deployment used automatic SQLite fallback, preserve its local files and reconcile them with the primary before retiring that deployment. The upgrade does not import those files. Re-enter infant ages that older versions stored as blank.

The database initializer creates the additive `field_visit_dates` table. Existing records keep unknown visit times. Deploy the web client after confirming schema creation. Refresh the PWA and download updated packs. Test on target phones with synthetic accounts, including microphone permission, available local languages, offline playback and notification delivery.

From `frontend` run `npm test`, `npm run typecheck`, `npm run lint`, `npm run build`, `npm run test:browser -- chrome` and `npm run test:roadmap -- chrome`. Browser tests mock the API. In `backend`, use a disposable test database and run `python -m pytest tests/test_community.py tests/test_flow.py tests/test_clinic.py tests/test_coordination.py`.
