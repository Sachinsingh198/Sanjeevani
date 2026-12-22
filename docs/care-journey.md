# Sanjeevani care tools

See [the pilot guide](care-pilot.md) for current member reminders, clinical requests and field records.

The new signed-in home is at `/mitra`. The existing dashboard, checklist and first-aid pages are still available at `/mitra?tab=overview`, `/mitra?tab=remedies` and `/mitra?tab=firstaid`. Use **Find care** or `/care/search` to find a tool by name. Browser speech recognition is optional and may send audio to the browser provider. Use it for navigation commands only.

## Pilot setup

1. Install the frontend lockfile with `npm ci` and build with `npm run build`. Run the existing FastAPI service. Its startup table creation includes `care_items`. The database user must be able to create the new table and indexes or an operator must provision them before starting the service.
2. The community directory starts empty. Set **CARE_STAFF_IDS** in the backend environment to a comma-separated list of verified, non-demo ASHA and admin user IDs. Restart the backend. Membership and the matching application role are both required. Keep the variable empty on public demo instances. Every signed-in patient can see approved workers’ names, IDs and assigned facilities.
3. ASHA workers open **Community requests**. Admins open **Community review**. Workers submit facility information, hours, access details, events and road updates. An approved admin publishes after checking the source. Admin submissions publish immediately. Remove and replace stale entries. Published entries are public. Never include personal data. Facilities expire after 30 days, road updates after 24 hours, and events at their start. Cached entries can remain visible offline until expiry even if withdrawn on the server.
4. **Nearby care** sorts by straight-line distance when the user allows geolocation and coordinates are available. Walking and driving estimates open Google Maps. These are external routes, not live road or ambulance dispatch feeds.
5. **ASHA & family** sends an explicitly addressed callback or visit request to a selected worker’s inbox. The worker can accept and mark it complete. There is no automated dispatch. An optional **VITE_CALLBACK_NUMBER** in the frontend build environment adds a dial link for a partner’s existing missed-call line. Configure only a verified partner number. The partner handles actual calls. Dialect corrections go to human review. They never change a model automatically.
6. A caregiver receives only the selected note for seven days. Confirm the numeric recipient ID directly with them. With permission they can propose reminders. The owner must accept to create an account reminder. Removing the share revokes access and deletes pending proposals. It cannot undo copies or accepted reminders. The inbox refreshes on focus, every minute and on request. Private items expire after seven days, except appointment requests which expire seven days after the proposed time. Expired rows are hidden on reads and purged on the next submission.

## Privacy and device behavior

- **Guest consult** starts with limited local guidance. Online turns use the existing anonymous chat endpoint with credentials omitted and require opt-in. The server may retain online messages. Clearing guest mode resets the local view and conversation ID only.
- **Health memory** stores confirmed facts in IndexedDB, scoped to one account and family member on that device. Notes are inserted into an editable draft only when selected. The body map also prepares an editable draft. Draft content for navigation stays in memory. Sending it uses the existing consultation system.
- **Preferences** offers a member-specific passphrase for the local journal, including notes, saved readings and garden progress. Locking uses Web Crypto PBKDF2 and AES-GCM. The key is held in memory until manually locked, backgrounded, switched or reloaded. There is no recovery or cloud backup. Use HTTPS or localhost. A lock does not encrypt existing account data, chats, server records, browser history, exported files, spoken audio or account reminders. Do not rely on a shared login for confidential access between unrelated people. Use separate accounts. Shared phone mode masks the text of browser alerts going forward. Third-party push settings remain separate.
- **Reports** accepts manual entry or opt-in upload to the existing document service. Extraction depends on the configured provider. Check each value against the original. Changes are numeric only, with exact matching units and different chronological dates. There is no automatic dose calculation. The visit planner combines selected notes with bilingual headings and preserves original wording. Downloaded copies are plain text.
- **Referral passes** render selected fields locally. A scanner can read all included fields. No clinical information is sent to a QR service.
- **Offline pack** saves a selected language guide and public directory in the browser. Audio is optional and depends on the speech service. The production PWA needs a successful online installation. Clearing site data removes local journals and offline packs. Queued screenings stay on this device because there is no offline screening upload endpoint.
- The timeline displays new member-tagged consultations, saved notes and local follow-ups. Older account consultations remain in the full dashboard. Old unscoped follow-ups are not automatically assigned to a family member. New account reminders carry a family member ID. Legacy reminders appear under Self. Garden contributions share only a count on this device.

## Verification

Run from the frontend directory with a Vite preview running on the supplied URL. The browser scripts use mock user and API fixtures.

```sh
node --test tests/*.test.mjs
node tests/journey.mjs http://127.0.0.1:4173 chrome
node tests/mobile-rendering.mjs http://127.0.0.1:4173 chrome
node tests/conversation-ui.mjs http://127.0.0.1:4173 chrome
node tests/care-checklist.mjs http://127.0.0.1:4173 chrome
node tests/responsive-care.mjs http://127.0.0.1:4173 chrome
node tests/navigation.mjs http://127.0.0.1:4173 chrome
```

From the backend directory, run `python -m pytest tests/test_community.py`. The tests use an isolated in-memory database. Before a live pilot, validate the provider configuration, staff accounts, mobile speech and notification behavior, directory content and clinical workflows with the participating team.
