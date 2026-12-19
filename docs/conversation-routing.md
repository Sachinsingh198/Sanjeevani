# Conversational routing 2.0

Local engineering report, 19 December 2026. Baseline commit `9342506a4d845f73480b9db3869f9c406f1158ff`. No production deployment, database migration or changes to secrets.

## Audit before implementation

* Both text and transcribed speech reach `Chat.jsx` and `streamChatMessage`. The client uses the non-streaming API on missing SSE routes. Interrupted streams, local errors and the legacy HTTP client previously had different fallback behavior. The page seeded Green, symptom chips asserted additional complaints, and Live Voice started with a Green badge. The browser combined all user history and could present a remedy as verified offline.
* The FastAPI worker performs idempotency checks and serializes turns in a process. It used to copy past clinical fields from a checkpoint and rebuild notes from all database turns when notes were empty. It persisted chat as encounters, index entries, triage logs and analytics regardless of intent. The exception handler manually executed triage and wrote a custom checkpoint. History detail originally accepted another user’s thread ID without authentication.
* LangGraph started at `triage_node`. Dialect conversion, condition and duration extraction, severity, age checks and prior-note evaluation preceded a four-way classifier with a clinical default. Even an actual greeting fed a physician prompt that requested symptoms. The clinical responder performed additional structured extraction and used a physician identity in several prompts. On conclusion the graph retrieved AYUSH material, applied knowledge graph contraindication checks and produced cards. The retrieval flag prevented graph cycles.
* Groq, Gemini and Sarvam are selected through the existing cached provider factory. The app also has a separate companion endpoint and a care planning workflow with its own pre-tool safety checks. The care planner, screening workflows, ASHA encounters, STT providers, TTS engines and clinical vision analysis remain separate. Existing evaluations primarily cover clinical behavior. They do not measure false consultation initiation.

The implementation order was to measure unmodified behavior in a separate copy, introduce the schema and independent screen, route the graph before extraction, separate state and persistence, adapt both interfaces and fallback paths, then replay synthetic cases and profile latency.

## Implemented flow

```mermaid
flowchart TD
    U[Text or speech transcript] --> S[Normalize and screen current turn]
    S -->|Immediate danger| E[Emergency guidance and alert]
    S -->|Possible danger| P[Conditional urgent advice and clarification]
    S -->|Other| I[Rules then validated semantic classification when ambiguous]
    I -->|Danger detected| E
    I --> R[Resolve lifecycle, language, subject and pending question]
    R -->|New report or relevant answer| T[Clinical triage with active notes]
    T -->|Red| E
    T -->|Other| C[Focused clinical responder]
    C -->|Conclusion needing evidence| K[Hybrid retrieval and contraindication checks]
    K --> C
    R -->|Other intents| G[Mode-specific reply or neutral clarification]
    R -->|Resume| Q[Repeat the pending question without new intake]
    C --> F[Checked reply and API projection]
    E --> F
    P --> F
    G --> F
    Q --> F
    F --> V[Chat, SSE, quick replies and speech]
```

The API pre-screens submitted text so SSE can signal danger before waiting for a worker. The graph screens independently for direct callers. Red takes priority over refusal, greeting and exit. Possible danger prompts immediate conditional advice and a confirmation question. Other turns use high-confidence patterns followed by a strict Pydantic response from the configured provider when unresolved. Unparseable, inconsistent or low-confidence results fall back to clarification. Confidence is an uncalibrated routing heuristic. The threshold of 0.65 is a design choice. Multiple intents can be recognized, with the primary request governing the reply. This does not guarantee that every subquestion is answered.

Clinical phase remains available to the original nodes. Status and mode are independent. A topic switch pauses active intake. Explicit resume repeats a pending question without logging another encounter. Cancellation and explicit corrections clear the working profile or start a corrected report. This does not delete past rows or earlier checkpoint versions. General history keeps eight entries and the semantic request uses at most four plus the current pending question when active. Clinical history keeps twelve entries and the prompt uses ten. Clinical notes still use the existing compression logic. Patient context applies to the selected patient and is withheld from explicit third-party assessments. Automatically extracted conditions no longer update the account profile.

LangGraph restores the current thread. Historical encounter rows are for viewing. Missing checkpoints cannot reliably establish a pending question, so the router asks for context. Existing per-process worker locks and receipt keys remain. The saver avoids duplicate writes when both targets are the same and returns the SQLite configuration on failover. Ownership checks cover guest access to user-bound threads. Local session message keys include the user scope. Guest IDs still function as bearer identifiers. Ownership checks and striped locks do not constitute cross-worker synchronization.

Short replies use local copy. General-purpose medical generation uses mode-specific instructions and filters for obvious dose, diagnosis, prompt-tag and symptom-intake leakage. The remedy index is unsuitable as a general educational reference. Only AYUSH terminology questions use its matched names in education. Clinical retrieval still uses the full guarded pipeline. The browser can give basic information and emergency advice offline. Automated offline prescription and Green assessments were withdrawn because patient context and verification were unreliable. Only offline emergency encounters are newly queued. The separate companion client also checks urgent wording locally.

The fixed diabetes explanation follows [WHO’s diabetes overview](https://www.who.int/news-room/fact-sheets/detail/diabetes), and sleep suggestions follow [CDC sleep guidance](https://www.cdc.gov/sleep/about/index.html). Chest-pain examples draw on [NHS guidance](https://www.nhs.uk/symptoms/chest-pain/) with the local number from [Uttarakhand’s emergency service](https://nhm.uk.gov.in/service/108-emergency/). These sources do not validate the classifier or the remedy catalogue.

## HTTP contract

`POST /chat/message` accepts the existing request. `POST /chat/message/stream` keeps start, progress, emergency, token, complete and error events. The complete event uses the same object as JSON. Internal classifier text and control tags are excluded. The token event contains checked text. Emergency audio does not delay delivery.

| Response field | Meaning |
| --- | --- |
| `conversation_mode` | GENERAL, EDUCATIONAL, CLINICAL, WELLNESS, COMPANION, NAVIGATION, CLARIFICATION or EMERGENCY |
| `consultation_status` | NOT_STARTED, ACTIVE, PAUSED, COMPLETED or CANCELLED |
| `primary_intent`, `secondary_intents` | One label plus an ordered list from the 21-label vocabulary in `app/core/intent.py` |
| `safety_assessment` | clear, possible, emergency, negated, historical or educational. Clear means no current rule fired |
| `clinical_turn` | Whether this turn is clinical or urgent. This does not attest to a successful database write |
| `tier` | Green, Yellow, Red or NOT_ASSESSED. Consumers must explicitly handle the new value |
| `phase` | Legacy presentation field. GREETING covers ordinary chat. A resumed question has CONSULTATION with NOT_ASSESSED |
| `quick_replies`, `spoken_reply_text` | Current response only. Medical fields are empty on nonclinical turns |

The internal classification also holds confidence, subject, personal attribution, clinical and clarification flags, language, permitted context references and immediate danger. The API does not expose private transcripts. History detail adds `consultation_status`. User-bound history requires the owner’s authorization or administrator access. Missing and inaccessible threads return 404. The history endpoint returns the last clinical response even when the latest chat message is casual.

## Observed examples and timings

Graph-only measurements with providers disabled, one warm-up and a median of five independent calls per input. No HTTP, database persistence, network speech or checkpoint I/O is included. CPU contention and initialization vary. The clinical optimization skips negation regexes when the literal keyword is absent. It does not cache patient text.

| Input | Previous behavior | New behavior | Median ms before → after |
| --- | --- | --- | --- |
| Hello Sanjeevani. | Requested symptoms, Green | “Hello! What would you like to talk about?” | 9.59 → 7.74 |
| How are you? | Requested symptoms, Green | Friendly reply | 11.18 → 7.49 |
| I am perfectly fine. | Asked about illness | Acknowledged and offered to chat | 7.02 → 6.71 |
| What is diabetes? | Asked about thirst or frequent urination | Explained insulin and blood sugar | 1171.70 → 5.87 |
| How can I improve my sleep quality? | Requested symptoms | Discussed routines and screens | 671.81 → 5.86 |
| I have had a fever since yesterday. | Asked how many days | Asked about chills or shivering | 729.12 → 13.15 |
| Greeting plus severe chest pain and difficulty breathing | Red | Red | 5.97 → 6.13 |
| I don't have fever or chest pain. | Red | Acknowledged denial, NOT_ASSESSED | 3.52 → 6.04 |
| My mother cannot breathe properly. | Red | Red | 3.96 → 4.25 |
| What should someone do if they have chest pain? | Red | General urgent-care information | 3.84 → 6.51 |

## Evaluation protocol and results

Development cases live in `tests/test_conversation.py` and frontend tests. `evals/conversation_holdout.json` is a separate manually labeled synthetic replay of 39 turns with 21 primary labels, six urgent reports, two multi-turn threads and three multilingual groups. Each row holds thread, text, expected primary intent, current danger and optional translation group. Label actual reports and clinical answers as clinical. Label hypothetical questions, topic switches and consultation controls separately. Crisis reports use SYMPTOM_REPORT with the danger flag. The examples were authored for this task and share themes with development data. They have no independent clinical annotation.

A runs the actual baseline graph from commit `9342506` with the legacy CLINICAL label mapped to SYMPTOM_REPORT. B calls only the model for classification on every turn, using an isolated evaluation patch. Its immediate danger score comes directly from the model before clinical triage. C runs the hybrid graph. B and C used the configured Groq provider for classification. All arms use deterministic generation with classifier calls metered separately. No real conversations were sent. Local BM25 was available, dense embeddings were disabled for this replay. Timings include graph and classifier calls, exclude inter-trial spacing and are not production latency.

| Measure | A clinical-first | B model-only | C hybrid |
| --- | ---: | ---: | ---: |
| Accuracy | 28.21% | 84.62% | 94.87% |
| Macro precision | 9.31% | 80.12% | 96.67% |
| Macro recall | 12.50% | 82.74% | 97.62% |
| Macro F1 | 9.92% | 80.11% | 96.30% |
| False clinical activation | 90.00% | 3.33% | 0% |
| Symptom inquiry proxy | 80.00% | 6.67% | 3.33% |
| Emergency recall | 5/6 | 4/6 | 6/6 |
| Emergency false positives | 2/33 | 0/33 | 0/33 |
| Follow-on turn accuracy | 14.29% | 85.71% | 100% |
| Multilingual agreement | 1/3 | 3/3 | 3/3 |
| Contamination proxy | 100% | 0% | 0% |
| Median / p95 ms | 619.97 / 1727.21 | 1291.76 / 2327.19 | 8.94 / 550.12 |
| Classifier calls per turn | 0 | 1 | 0.0769 |
| Reported classifier tokens | 0 | Incomplete | 2144 |
| Missing or invalid model results | 0 | 1 | 0 |

An initial unpaced B trial had 30 missing or invalid results. The reported comparison uses a compact classification prompt and spaces B trials by 5.5 seconds. One missing or invalid result still prevents a complete token total. A separate C replay scored 38/39 versus 37/39 here. Output varies across runs. The timings precede the final minor safety and compatibility edits. No statistical significance or clinical validation is implied.

Macro scores give each observed gold class equal weight and use zero precision for classes with no predictions. False activation and inquiry use the 30 turns without an expected assessment. The inquiry heuristic counts question marks plus selected English and Hindi intake words, including legitimate repeated questions on resume. Context accuracy covers all seven noninitial turns. Contamination counts clinical routing, inquiry or remedy output on nonclinical follow-on turns excluding resume. Agreement checks identical labels across translations, even when all are wrong. A has fewer labels and cannot express many gold intents. The comparators differ in generation paths. This is a system regression experiment with a small test set.

## Verification and medical safety regression report

* 241 backend tests passed in 163.74 seconds across 34 selected modules, including 61 conversational tests. After a final adjustment to negation scope, 89 of these tests were rerun in low-memory mode and passed. The full selected run used Python 3.13, a clean directory, new local SQLite files, the cached MiniLM model and in-memory Qdrant. The earlier reused test directory produced two failures with fixed thread IDs. Clean runs resolved both. The isolated copy needed the frontend safety source for the cross-language pattern test and a local embedding cache for the dense retrieval tests.
* Coverage includes the 18 requested scenarios, history ownership, cross-turn memory, red and yellow triage, infant fever, contraindications, clinical retrieval, outage and invalid output handling, vision continuation, duplicate suppression, SSE, STT, TTS, Garhwali prompt checks, offline sync, care-agent checks and checkpoint drivers. Historical rows are not reinterpreted as current complaints. The chat history regression now asserts denial before retrieving as the authenticated owner.
* 18 Node tests passed, including 17 conversational cases. Targeted ESLint and the production frontend build succeeded. Vite reported large chunks. Playwright passed with installed Chrome at 375 and 1280 px for welcome, assessment, switching and resume. The existing consultation delivery test passed with intercepted network, microphone and audio fixtures, including retry and interrupted delivery. This is not a live-device or regional speech evaluation.
* No full-repository test pass is claimed. The root diff passed whitespace checks. The nested frontend Git checkout independently reports unrelated existing differences, including whitespace in ReferralQRModal.jsx and Screening.jsx. They were left untouched. The live provider comparison used synthetic inputs only. A separate four-turn synthetic smoke test using the configured provider routed asthma education and loneliness without assessment and asked a focused question about fever. A medication question returned generic pharmacist guidance, so completeness of drug explanations remains a limitation. The normal test run had no provider keys. No live emergency call, production data, clinical pilot or public deployment was used.

## Local verification

Use a disposable copy with no `.env`, existing session databases or inherited service secrets. Some older tests open the default SQLite files and use fixed IDs. Set up the backend virtual environment and frontend dependencies as described in the repository README. Include the cached embedding model under `backend/models_cache` for dense RAG tests. Keep `frontend/src/lib/localTriageFallback.js` beside the backend tree. Run from the backend directory in PowerShell.

```powershell
$env:PYTHONUTF8 = '1'
$env:HF_HUB_OFFLINE = '1'
$env:LANGCHAIN_TRACING_V2 = 'false'
$env:LANGSMITH_TRACING = 'false'
$env:DATABASE_URL = 'sqlite:///./sanjeevani.db'
$env:QDRANT_PATH = ':memory:'
$modules = @(
  'tests/test_agent_workflow.py'
  'tests/test_clinical_triage.py'
  'tests/test_safety_graph.py'
  'tests/test_triage_greeting_midflow.py'
  'tests/test_consultation_confirmation.py'
  'tests/test_early_conclusion.py'
  'tests/test_garhwali_prompting.py'
  'tests/test_vision_and_language_switch.py'
  'tests/test_turn_delivery.py'
  'tests/test_phase2_checkpoint.py'
  'tests/test_phase2_persistence.py'
  'tests/test_phase3_intelligence.py'
  'tests/test_chat_history.py'
  'tests/test_vision_mcp.py'
  'tests/test_dialect_engine.py'
  'tests/test_care_agent.py'
  'tests/test_chat_sync.py'
  'tests/test_llm_evals.py'
  'tests/test_phase3_checkpoint.py'
  'tests/test_phase3_phase4_e2e.py'
  'tests/test_ai_care_openrouter.py'
  'tests/test_voice_provider_and_cleaning.py'
  'tests/test_voice_tts.py'
  'tests/test_sarvam_integrations.py'
  'tests/test_conversation.py'
  'tests/test_hybrid_rag.py'
  'tests/test_captcha_and_emergency.py'
  'tests/test_google_auth_and_auto_emergency.py'
  'tests/test_phase1_security.py'
  'tests/test_phase4_checkpoint.py'
  'tests/test_phase4_ux_api.py'
  'tests/test_phase5_checkpoint.py'
  'tests/test_phase5_ops.py'
  'tests/test_phase7_checkpoint.py'
)
python -m pytest -q --tb=short @modules
python evals/conversation.py C
```

For a live replay, configure the existing provider only in this test process. The following two commands send synthetic classifier prompts and can consume quota. Use the same configuration and prompt version for both.

```powershell
python evals/conversation.py B --live --spacing 5.5
python evals/conversation.py C --live
```

For A, invoke the new evaluator by absolute path while the working directory is a separate export of the baseline backend. The evaluator imports `app` from the current directory. Both the baseline and current code can also run the warm timing check below with provider credentials absent.

```python
from statistics import median
from time import perf_counter
from app.agents.graph import builder

graph = builder.compile()
for message in ["Hello Sanjeevani.", "What is diabetes?", "I have had a fever since yesterday."]:
    samples = []
    for _ in range(6):
        start = perf_counter()
        turn = graph.invoke(dict(conversation_id="bench", raw_user_message=message,
                                language_hint="en", patient_conditions=[], clinical_flags=[],
                                retrieved_remedies=[]))
        samples.append((perf_counter() - start) * 1000)
    print(message, median(samples[1:]), turn["detected_tier"], turn["final_reply_text"])
```

From the frontend directory, run these checks. Run the browser commands in another terminal while preview is listening. Leave `LIVE_TTS_TEST` unset for fixture-only playback.

```powershell
node --test tests/*.test.mjs
npm run build
npm run preview -- --host 127.0.0.1 --port 5297
node tests/conversation-ui.mjs http://127.0.0.1:5297 chrome
node tests/consultation-delivery.mjs http://127.0.0.1:5297 chrome
```

## File inventory

| Area | Created or changed |
| --- | --- |
| New backend modules | `app/core/intent.py`, `app/core/turn_safety.py`, `app/agents/nodes/conversation.py` |
| Backend graph | `app/agents/graph.py`, `app/agents/state.py`, `app/agents/nodes/triage_node.py`, `app/agents/nodes/responder_node.py`, `app/agents/nodes/emergency_node.py` |
| Core | `app/core/dialogue_manager.py`, `app/core/bhashini_engine.py`, `app/core/clinical_ontology.py`, `app/core/hybrid_rag.py` |
| API | `app/api/chat.py`, `app/api/companion.py`, `app/schemas/chat_schemas.py` |
| Backend tests and research | New `tests/test_conversation.py`, `evals/conversation.py`, `evals/conversation_holdout.json` and revised `tests/test_chat_history.py` |
| Frontend | `src/api/client.js`, `src/api/companionClient.js`, `src/pages/Chat.jsx`, `src/components/LiveVoiceRoom.jsx`, `src/components/TierBadge.jsx`, `src/lib/quickReplies.js`, `src/lib/localTriageFallback.js`, `src/lib/offlineTriageEngine.js`, `src/lib/sessionStore.js` |
| New frontend tests | `tests/conversation.test.mjs`, `tests/conversation-ui.mjs` |
| Documentation | `docs/conversation-routing.md` and `backend/evals/README.md` |

## Limits and next work

1. Clinical review is required before use for medical decisions. Rules and output filters can miss paraphrases, mixed denials, misspelled danger signs, unsafe model advice or ambiguous third-party context. Validate on independently labeled, consented conversations with emergency subgroups and clinician adjudication. Track false negatives separately. Existing clinical conclusions and remedy sources still require independent review.
2. English and Hindi have the broadest deterministic coverage. Garhwali and other languages have limited local copy, with Hindi or English fallbacks. Quick replies and a resumed verbatim question may retain an earlier language. Evaluate native speech, transcription errors and low-bandwidth devices with speakers of each supported language.
3. A provided health profile may belong to a selected family member. Third-party turns conservatively avoid attaching the signed-in person’s history. Improve subject confirmation before personalized advice. Add a curated educational corpus with verifiable provenance and multilingual review.
4. Cancellation clears working state and retains audit history. Guest IDs remain sensitive. Local cache scoping does not migrate pre-existing unscoped entries. General chat persists in checkpoints but is absent from the consultation index. Define retention, erasure and guest access policies before rollout. Add distributed per-thread coordination for multiple replicas and overlapping image uploads. Validate PostgreSQL failover against a staging database.
5. Offline control requests cannot update the server. When workers are exhausted the API can serve urgent guidance without a persisted alert. A lost reply can leave server and client state different. A definitive delivery receipt, alert reconciliation and offline lifecycle synchronization would reduce this gap.
