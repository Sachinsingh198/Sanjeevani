# Care records and responder follow-up

## What the app records

The selected family profile travels with new consultation threads, including image scans and queued offline Red turns. A profile belongs to an account. Family profiles share account credentials and do not provide separate access controls. A new profile starts a separate chat. Existing records without a profile stay unassigned unless a device already knows their association. Open older records from the account holder’s overview.

**My records** combines saved consultations with the current profile’s device journal. Blood pressure is saved as a pair of measurements. Glucose retains the selected unit. The existing reports and monthly trends views compare readings. Care dates come from the user. The Today screen shows a generic reminder when a plan is due. When creating a plan or reviewing an upcoming one, opt into one reminder for the day itself, one day earlier or one week earlier. Choose a future time in the device’s local time zone. The account reminder includes a generic message, plan ID and profile ID. It excludes the vaccine name, notes and readings. Delivery depends on notification settings, permissions and device availability. Completing the plan cancels the linked reminder. If that fails, use **Retry cancellation** when online. Use the journal’s backup and lock controls for local data.

## Calendar and readings

Open **Family calendar** in My records. Start with the selected profile or choose all unlocked profiles to see care dates on this device, active reminders and accepted appointments. The calendar hides locked profiles. Select a day to filter the agenda. Select an entry to switch profiles and open its source.

**Health trends** displays measurements by date and then by entry time. Horizontal spacing follows the sequence of readings. Each test and unit has its own chart. Use the slider or readings list to inspect the values. The medication summary counts recorded actions only.

## What a staff alert means

A manual SOS allows the caller to edit the patient and current village before sending. The callback phone belongs to the reporting account. Unknown locations stay unassigned and need admin review. A profile village may be stale. Confirm patient, callback and current location before acting. A server receipt, recorded contact or referral cannot confirm transport or arrival.

An offline Red chat creates an alert when its turn commits. Repeated uploads of the same turn return a receipt without creating another alert. Staff see a delayed report marker and the original device timestamp. Reconnection does not trigger automated calls. Device clocks may be wrong. Never assume an offline alert reached a responder.

The open SOS dialog and expanded report history check for updates every 30 seconds while visible and online. Reopening or reconnecting triggers a new check. A failed refresh leaves the previous result labelled as potentially stale.

The staff queue flags unacknowledged reports once the server receipt is at least 10 minutes old. Set ALERT_ESCALATION_MINUTES to change this operational threshold. It is independent of clinical severity. The admin dashboard shows a supervisor notice and the oldest overdue reports appear first. Acknowledgement clears the escalation and keeps the follow-up open. Demo SOS reports are excluded. Staff need to be online with a dashboard open to see these notices. No external call, SMS or ambulance dispatch occurs.

Staff request the open queue with `open_only=true&only_unacknowledged=false`. Pass queue_page=1 to receive the first page of 25 items, page count, unseen count and overdue count. Record each attempt as contacted or unreachable. Retry after an unsuccessful attempt. After contact, record referral or close follow-up. Closing means staff finished follow-up. Patient recovery, admission and transport are separate outcomes.

The server stores the actor, step and time for each update. Both roles use `POST /asha/alerts/{id}/outcome` with `status` and `expected_step`. Refresh after a conflict. Older acknowledged rows start at step zero. Signed-in reporters can check their own alert status in the open SOS dialog. This lookup returns only the latest status.

Open **My records → Emergency reports and staff updates** to see up to 20 recent reports linked to the selected family profile. Each timeline shows when the server received the report and when staff recorded actions. Delayed reports also show the original device time. Demo alerts have a separate label. The timeline excludes symptoms, contact details and staff identities. Reports created before profile tracking began, guest reports and ASHA field visits stay outside this view.

The sync client sends the account ID that owns the local queue and checks the same ID in the server receipt. If sign-in expires, sign back in to the original account. Only confirmed entries leave the queue. When the server rejects a batch because of a profile conflict, invalid entry or size limit, the app retries smaller groups. Unconfirmed urgent reports keep the warning visible. Use **Sync & storage** to review counts. Deleting a queue removes its unsent records.

## Release checks

Startup adds the nullable `conversation_index.member_id` column and the `alert_events` and `alert_reports` tables. Back up the database before rollout. Verify existing consultations and acknowledged alerts on staging, then deploy the backend before the web client. Do not run mixed versions of the API during offline sync. Old API versions may acknowledge a turn without creating its staff alert.

Run `python -m evals.screen_report` from the backend directory and `npm test` from the frontend directory. Both read `backend/evals/screen_cases.json`. The report lists synthetic disagreements and missed or extra emergency flags by language. These examples exercise the text screening functions only. Older evaluation reports may cover other datasets and components.

Before a field pilot, ask native speakers and clinicians to review disjoint, consented cases for each language, including Kumaoni. Record dialect, transcription quality, clinician label, disagreement resolution and rule version. Keep identifiable text and recordings out of this repository. Report the number of evaluated cases, missed emergencies and false escalations per language. Check alert-to-acknowledgement times, contact attempts, completed referrals and unresolved cases separately with field staff. Verify recovery from network loss and provider failures with test contacts.
