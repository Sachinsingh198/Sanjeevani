# Admin and ASHA workspaces

Preview the [desktop dashboard](ui-redesign/staff/admin1280.png), [mobile dashboard](ui-redesign/staff/admin390.png) and [mobile field diary](ui-redesign/staff/asha390.png). These screenshots use test accounts and sample records.

## Coordinate a field visit

1. In **Admin → Accounts**, assign a specific village to an ASHA account. Village matching ignores capitalization and surrounding spaces. A blank or generic village cannot receive a request.
2. In **Field desk → New request**, choose the village and enter instructions. Everyone assigned to that village can read them, so leave out patient identifiers.
3. In **ASHA → Inbox**, one worker accepts the request. Only that worker can mark it complete. Both workspaces refresh the inbox every 30 seconds while visible and online. Manual refresh is also available.
4. Check **Field desk → Completed** for the outcome or **Activity** for the history. Acknowledging an alert, completing a request and recording a follow-up are separate actions. Requests appear in the app only. No SMS or emergency service is contacted.

## Record and recover visits

- **New visit** saves to the current device. Use **Sync now** online. After a connection loss, the open ASHA page retries pending visits on reconnect. A Red visit reaches the server alert list only after successful upload.
- **Follow-ups** includes open Red and Yellow visits, plus visits with a review date. Marking a follow-up complete queues another sync. The server keeps the original visit details intact.
- **Sync → Restore synced visits** merges up to 500 recent visits for the signed-in worker and preserves pending local changes. A second device cannot recover visits that never reached the server. Confirm the pending count is zero before clearing browser storage or changing devices.

## Interpret reports

**Admin → Reports** counts field visits by sync time and chat records by their recorded time. The same person can appear multiple times. Keyword groups help review records and cannot confirm a diagnosis or outbreak. Village CSV exports use the current filters.

## Release checks

Release the API first. At startup the existing schema initializer creates `field_claims` and `field_followups`. Confirm both tables exist before switching the frontend. Historical dispatch entries stay out of the new inbox.

Use a disposable test database for the backend tests in `test_staff_workflows.py`, `test_admin_surveillance_and_config.py`, `test_asha_sync.py` and `test_phase4_ux_api.py`. From `frontend`, run `npm test`, `npm run build` and `npm run test:browser -- chrome`. The staff browser tests use intercepted requests and synthetic accounts.
