# Sanjeevani care pilot

## Start on a phone

Open **Today** at `/mitra` and choose the family member. Pin up to three tools. The first panel reflects that member’s next reminder, active recovery plan and low stock. Simple mode keeps large touch targets. The public home also offers a guest session and nearby care.

| Tool | What to try |
| --- | --- |
| Medicine cabinet | Confirm a prescription import or enter it manually. Record units taken, skipped or replenished, undo the latest entry and print the list. Set a separate refill reminder. |
| Recovery tracker | Open a concluded chat or start a personal plan. Record next steps, a referral status and a check-in time. Log changes until you mark the plan recovered. |
| Monthly summary | Review counts and repeated concern labels. Charts group readings by test name and exact unit. |
| Family overview | See reminders and counts by profile. Locked journals stay closed until unlocked by the member. |
| Doctor visit | Choose notes, readings and medicines. Review the preview before exporting or including it in an appointment request. Only the request form sends it to the clinician. |
| Women’s health | Record private dated notes. These are excluded from timelines, automatic summaries and handovers. Appointment reminders are optional and account-based. |
| Nearby care | Search staff-published facility details, transport information, events and road reports. The offline map plots coordinates. Identical place labels link local warnings to facilities. Confirm actual access with the facility. |
| Voice menu | Speak a tool name and confirm it. Device-only recognition needs browser support and an installed speech pack. A local voice is required to read back the prompt. Use buttons if unavailable. |
| Offline pack | Save Hindi and English guides, audio when the configured provider is available, and directory entries. Check cache status, storage and pending records. Test in airplane mode after an online PWA install. |
| Camp attendance | ASHA and admin accounts can create a device register, add participant codes and mark attendance. Publish public event information separately through Community. |

## Connect the pilot

1. Use separate verified accounts. In the backend environment set `CARE_STAFF_IDS` to verified ASHA and admin account IDs. Set `CARE_CLINICIAN_IDS` to clinician IDs after checking their identity and credentials independently. This second allowlist confers clinician inbox access regardless of the underlying account role. Keep both empty for public demos. Restart the API after changes. Never include demo accounts.
2. Use `/care/community` for the shared workflow. Publish only verified facility information, public transport details and road reports. Patients select a clinician for an appointment or a private review. Clinicians use the same page to accept a request or send the final review note. Requests for past times cannot be accepted. Acceptance records the clinician's agreement inside Sanjeevani. No external calendar, slot reservation, live ambulance tracking, dispatch confirmation or government integration is connected.
3. Appointment entries expire seven days after the proposed time. Reviews expire seven days after submission. Removing a clinician from the allowlist removes their incoming access on the next API request. Copies already seen cannot be recalled. The owner can revoke an item. Existing account reminders are managed separately.
4. For local demonstrations only, `VITE_ENABLE_DEMO=true` enables sample ASHA rows. Keep this flag unset for field deployments. Samples are separate from stored encounters.
5. On an ASHA phone, enable the member journal passphrase before collecting records. Keep the same account and profile active. The ASHA dashboard uploads batches of ten, persists acknowledged IDs and resumes pending records on reconnect while open. A conflict leaves remaining records locally available for review. Uploading a new red encounter creates a server alert once. The local follow-up checkbox records the worker's check-in on that device.

## Data and upgrades

- The device journal stores plans, inventory, private notes, camp registers and ASHA records. A passphrase protects that journal only. Losing the passphrase or clearing site data can permanently remove access. Server chat, notification schedules, local storage, process logs, exports and downloaded copies have separate lifecycles.
- Existing reminders without a member ID appear under Self. Household profiles under a shared account do not provide separate authenticated identities. Background alerts operate at account level. Use shared phone mode and review external push configuration before use.
- Older unowned queues and screening history remain untouched on the original device. They are excluded from automatic upload. Before upgrading an active field installation, reconcile pending encounters under the original worker’s supervision. Legacy server rows remain available to administrators. New server encounter IDs are prefixed by worker ID internally. A retry with a changed payload is rejected.
- The repository previously tracked local database files, session checkpoints, vector indexes and model caches. Their working copies remain in place. Excluding them from new commits does not clean historical clones, branches, forks or backups. Review exposure with the repository owner before sharing the repository. Coordinate any history cleanup separately. A clean deployment must provision its models and seed the vector indexes using the backend setup instructions.

## Verification

Run `npm ci`, `npm run typecheck`, `npm test`, `npm run lint` and `npm run build` in `frontend`. Use `npx playwright install chromium` and `npm run test:browser`, or `npm run test:browser -- chrome` with installed Chrome. Browser tests use isolated fixtures. The build budget is 220 KiB gzipped for the main JS entry and 60 KiB for the care journey chunk.

In `backend`, run `python -m pytest tests/test_community.py tests/test_clinical_triage.py` in the test environment. Test real devices, disconnected use, notification delivery, local dialects, care team identity and clinical content with pilot partners before field use.

## Pilot measures

Weekly, count eligible plans, completed check-ins, accepted appointment requests, completed reviews, upload conflicts and unresolved records after reconnect. Use aggregate counts. Review missing translations, mistaken speech matches, inaccessible routes and disputed guidance with participants. Clinical review and actual travel outcomes require confirmation from the participating care team.
