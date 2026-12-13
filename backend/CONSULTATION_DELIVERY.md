# Consultation delivery

## Running locally

Install the backend requirements in the active Python environment. PyAV is required to validate and normalize browser recordings. Start the FastAPI app through its lifespan so the SQLAlchemy schema includes `chat_receipts`. The application creates this table on startup. If schema changes are managed separately, provision the table from `app/db/schema.py` before rolling out the client.

## Turn contract

- Both `POST /chat/message` and `POST /chat/message/stream` accept `conversation_id`, `message_id`, `message`, `patient_context`, `language_hint` and `voice_mode`. Send a unique message ID per intentional turn. Reuse the same ID for the same turn across transports. Older clients that omit it do not receive deduplication.
- A receipt holds a digest of the account, conversation and message IDs, plus the time. The database rejects repeats for 24 hours. HTTP 409 or a stream error with status 409 means the turn was already claimed. Check history before submitting another turn. A receipt records acceptance, not successful completion. The receipt does not store the reply.
- The stream sends `start`, real workflow `progress`, an optional immediate `emergency`, and the checked reply in a `token` event. A `complete` event carries the structured response. The client uses the returned conversation ID. Internal model fragments can contain control tags and are withheld until responder processing is complete. A stream error is terminal. Do not automatically replay a disconnected stream.
- The browser stops waiting after 45 seconds. The server waits up to 42 seconds for graph work. Disconnecting cancels queued work where possible. A running synchronous workflow can finish and record an alert after the client leaves. The six-worker pool and per-thread locks are process-local. Across processes, the receipt constraint protects identical IDs, but distinct concurrent turns on the same conversation should be routed to the same worker or serialized upstream.
- Live voice uses the chat turn with `voice_mode=true` and `include_audio=false`. Legacy inline audio skips urgent replies. Switch the active family profile to start a separate conversation.

## Audio contract

- `POST /voice/stt` accepts multipart `file`, `language` and optional `provider`. The upload is limited to 6 MiB and 60 seconds of decoded audio. Use a reverse proxy request limit as well to bound multipart spooling before endpoint validation. Empty transcription results trigger provider fallback. Confidence is nullable. Language probability is not transcription confidence.
- `POST /voice/tts/stream` takes JSON. The GET variant has been removed so speech text stays out of URLs. Clients should honor the response MIME type and may use native speech if synthesis fails.
- Provider and settings endpoints return defaults or validate overrides. The web app stores choices by account in the current browser and supplies overrides with audio requests. These choices do not follow users across devices. Provider credentials remain server configuration.
- Only reusable public prompts are written to the new audio disk cache. Previous cache files are left untouched. Model tracing defaults to off. Check environment overrides before deployment.

## Regression checks

Run from the backend with a test database and test provider configuration. Set `LOW_MEMORY_MODE=true` to use local lexical retrieval without loading vector models.

```powershell
python -m pytest -q tests/test_turn_delivery.py tests/test_voice_tts.py tests/test_voice_provider_and_cleaning.py tests/test_chat_sync.py tests/test_chat_history.py tests/test_consultation_confirmation.py tests/test_sarvam_integrations.py tests/test_triage_greeting_midflow.py tests/test_clinical_triage.py tests/test_dialect_engine.py tests/test_phase7_checkpoint.py
```

From the frontend with Vite running, use `node tests/consultation-delivery.mjs http://127.0.0.1:5192 msedge`. The browser test intercepts the APIs and simulates a microphone. Verify real speech recognition and playback separately on supported devices.

