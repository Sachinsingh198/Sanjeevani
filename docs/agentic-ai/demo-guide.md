# Sanjeevani AI Care — Presentation & Demo Guide

Open **`http://localhost:5173/ai-care`** (or click **AI Care** in the top navigation bar / Patient Dashboard).

---

## Step 0: Configure Independent OpenRouter Key (Live Mode)
1. Click **Configure OpenRouter** in the Command Center header (shown automatically if unconfigured).
2. Paste your personal OpenRouter API key (`sk-or-v1-...`).
3. Choose an OpenRouter model (e.g., `openai/gpt-4o-mini` for balanced vision+JSON+tools, `google/gemini-2.0-flash-001` for audio+vision, or free tier `meta-llama/llama-3.3-70b-instruct:free` with graceful OCR-text & JSON extraction fallback).
4. Click **Save Key & Model**, then **Test Connection** to verify live connectivity cleanly without touching the clinical chatbot.
5. Note: Click **Demo Mode** anytime to demonstrate all three workflows safely using clearly badged synthetic scenarios even without an active OpenRouter key.

---

## Demo A — Medical Document Intelligence (Tab 2: Document Intelligence)
1. Upload a PDF/JPG/PNG health report (or click **Demo A: Sample Lab Report** / **Demo A: Sample Prescription**).
2. Observe the **Left Panel**: page preview, zoom controls (`+`, `-`, Reset), page thumbnails, and expandable Raw OCR / PDF Text.
3. Observe the **Right Panel**: truthful stage trace (`uploaded` -> `validating_file` -> `processing_document` -> `extracting_text` -> `classifying_document` -> `extracting_structured_info` -> `reviewing_uncertainties` -> `preparing_summary` -> `proposing_actions`), `Page 1` provenance links, `Verified` vs `Needs Confirmation` badges, and separated Facts vs. Plain-Language Explanation.
4. Click **Edit Fields** to adjust a field, click **Confirm Fields & Approve Summary**, select proposed tasks, and click **Create Approved Follow-Up Tasks**.

---

## Demo B — Voice-to-Action Multi-Goal Agent (Tab 3: Voice-to-Action)
1. Use **Start Voice Capture** (microphone + live waveform canvas + browser speech recognition), upload an audio file (with an audio-capable OpenRouter model like `google/gemini-2.0-flash-001`), edit the Hindi/English/Hinglish transcript directly, or click Demo B:
   - `"I want to prepare for my doctor's appointment next week. Review my uploaded report, prepare questions and remind me tomorrow evening."`
2. Click **Extract Goals & Generate Plan**.
3. Show the **4 Decomposed Goals**, session document grounding, clarification suggestions, and **Review & Approve Planned Actions** consent gate.
4. Toggle **"Simulate execution failure on first selected step"** to demonstrate tool failure (`Requires attention`), click **Approve & Execute Selected Actions**, then click **Retry** to verify graceful recovery!
5. Try the **Safety Escalation Test (`severe chest pain`)** to verify routine planning halts immediately and shows `108` emergency guidance.

---

## Demo C — Autonomous Care Coordinator (Tab 4: Care Coordinator)
1. Click **Demo C: Load Backlog** (or view tasks created from Demo A/B).
2. Click **Evaluate Task States** (explicitly zero LLM cost) to highlight the overdue task, dependency-locked task (`Blocked by dependency`), completion %, and **Next Recommended Action**.
3. Complete or retry tasks cleanly, export `.ics` calendar reminders, or submit feedback (e.g., *"Clinic visit moved to Friday evening"*) under **Adapt Coordinator Plan** to review newly proposed tasks.
