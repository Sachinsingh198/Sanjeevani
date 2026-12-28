# Sanjeevani 4.0 review guide

## Try the village

Use [Explore Mandal](ui-redesign/village/village-home.png) on the homepage or open `/try` without signing in. The [mobile tour](ui-redesign/village/experience.png) follows a fictional family, ASHA worker, doctor and district team. Choose a pin to explore the roles, or start the six-step tour. A simulated conversation explains what each person sees. No real appointment or referral is created.

## Patient and doctor

1. On [Today](ui-redesign/village/personal-week.png) at `/mitra`, open **Monthly journal**. Select a day to see recorded activity. Medicine counts come from manually logged doses. Missing entries are left blank. In voice consultation history, **Save reply** adds an AI response to the selected member’s journal.
2. Enable journal protection in **Care settings** to add a PDF, JPEG or PNG to **Document vault**. Each file can be up to 2 MiB, with 8 MiB total per journal. Choose a folder and optional expiry date. The vault flags dates within 30 days. Use the [optional expiry alerts](care-updates.md) to schedule an account reminder.
3. Open [Visits](ui-redesign/village/waiting-room.png) at `/journey?tab=queue`. For an accepted visit, open **Share a vault file**, choose a file and confirm. Pass the generated link privately to the assigned doctor. Copies of the link include its decryption key. Do not put links in analytics, tickets or public chat.
4. The doctor opens the link or pastes it in **Open pass → Visit document** on `/doctor`. Use a trusted device and verify the sender before opening an attachment. The patient can revoke the link. Replacing a link invalidates the previous one. Downloads require an accepted, unexpired visit and the assigned clinician’s approved account. Access expires at ten minutes or earlier when the visit ends. Saved copies remain with their recipients.
5. Before joining a video visit, **Check microphone and speaker** records a three-second clip for local playback. Close the control to discard it. A connected visit can show round-trip time when available.
6. A completed visit with a suggested follow-up can be enrolled under **Notes → Check-in & visit feedback**. A separate permission allows a single status update for up to 90 days. The patient can send or revoke it in **Check-ins**. The doctor opens **Follow-ups** to acknowledge it. Removing the original visit does not revoke this separate permission. Contact the clinic directly for time-sensitive concerns.
7. **Review in medicine cabinet** opens the completed visit’s instructions beside the entry form. Short single-line instructions can be copied into an empty field. This uses a temporary in-memory handoff. It never creates reminders, fills the medicine name or changes inventory automatically.
8. Patients may rate a completed visit once. The rating is linked to the visit for up to 90 days. [District](ui-redesign/village/district.png) shows the average after five ratings, plus counts of unreviewed updates, pending referrals and cancellations. Counts use current records. They are not cumulative.

## Field work and local resources

- In `/asha?tab=route`, open a household survey. Record only agreed details. The survey stays in the selected local journal. Coverage counts distinct registered household codes marked visited for the selected month. It does not count appointments or estimate population coverage.
- **Nearby** at `/care/nearby` includes six [Chamoli district listings](https://chamoli.gov.in/public-utility-category/hospitals/). The bundled data was checked on 27 December 2026. Confirm opening hours, phone numbers and directions before travel. The district listings supply no coordinates, so distance estimates require a separate geocoded entry. Export filtered public listings as CSV.
- In `/mitra/wellness/yoga`, choose **Show 3D instructor** to rotate a static example of the selected pose. Examples include [Warrior II](ui-redesign/village/virabhadrasana.png), [tree](ui-redesign/village/vrikshasana.png), [chair](ui-redesign/village/utkatasana.png), [mountain](ui-redesign/village/tadasana.png) and [cobra](ui-redesign/village/bhujangasana.png). The illustrated steps work without WebGL. Camera feedback estimates visible joints in two dimensions. The reference model cannot validate camera accuracy.

## Release checks

The backend creates `visit_extras` through the existing SQLAlchemy startup routine. Upgrade the backend before publishing the client. Confirm database creation privileges and check the community inbox. Expiry is enforced on reads. Expired rows are cleaned up during subsequent community submissions or visit supplement writes. Existing database snapshots have their own retention periods.

The Chrome workflows use fictional records and mocked APIs. The backend tests exercise authorization separately. For deployment, check the configured public share origin and verify signed-in and signed-out links on the intended devices. Physical phone testing, production backup restoration and clinical validation require separate verification.
