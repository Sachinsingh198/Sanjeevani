# Sanjeevani AI Care Agent — Presentation Demo Guide

**Target Route:** `http://localhost:5173/care-agent` (also reachable from the **Care Agent** navbar link and Citizen Dashboard `/mitra` launch banner).

---

## Quick Start Before Presenting

1. **Full Live Stack (Recommended):**
   - Terminal 1 (Backend): `cd d:\Sanjeevani\backend && .\.venv\Scripts\python.exe -m uvicorn app.main:app --port 8000`
   - Terminal 2 (Frontend): `cd d:\Sanjeevani\frontend && npm run dev`
2. **Zero-Dependency Demo Fallback (Guaranteed Offline-Safe):**
   - Even if only the frontend runs (`npm run dev` or `vite preview`), navigating to `/care-agent` automatically detects backend unavailability, shows **`DEMO MODE • Deterministic Simulation`**, and runs deterministic simulated tools cleanly. You can also toggle **Preview Offline Demo Mode** directly in the Care Agent header.

---

## Step-by-Step Presentation Script (4 Minutes)

### Part 1: Show Isolation & Contrast with Existing Chatbot (30s)
1. Point out the header button **Open Dr. Sanjeevani Chat** (`/mitra/chat`) — note that **Dr. Sanjeevani** remains completely untouched for clinical symptom consultation.
2. Introduce **Sanjeevani AI Care Agent** as a goal-driven task planner with human-in-the-loop approval and verifiable tools.

### Part 2: Main Walkthrough — Doctor Appointment Prep (90s)
1. Click the quick preset button **Prepare for Doctor Visit** (or enter `"I want to prepare for my doctor's appointment tomorrow morning."` and click **Plan Health Goal**).
2. Point out the **Agent Workflow Stepper** (`Understand Goal` → `Gather Context` → `Create Plan` → **`Await Approval`**).
3. Emphasize **no tools have executed yet**: tasks sit cleanly in `Pending`, and the **Review & Approve Planned Actions** card asks for explicit confirmation.
4. *(Optional)* Adjust the **Date / Time** inside the `Prepare pre-appointment review reminder` task, then click **Approve & Execute**.
5. Walk through the completed **Task Tracker**:
   - Interactive checklist items (`Summarize top symptoms...`, `Organize duration timeline & current medication checklist`).
   - Curated **MedlinePlus & NHS** visit guide article.
   - Matched **Wellness Studio** breathing exercise (`Box Breathing`) with direct link to `/mitra/wellness`.
   - Validated **In-App Pending Reminder** (`Download Calendar File .ics`), explicitly disclosing that no external SMS/push was sent.
6. Point to the **Agent Activity Log** on the right showing transparent tool calls, decisions, and completion verification.

### Part 3: Failure Handling & Recovery (45s)
1. Click **New Workflow** → click **Improve Sleep Routine**.
2. In the approval card, check **Demo option: test tool failure & retry handling on first step**, then click **Approve & Execute**.
3. Show how the workflow stops cleanly at **`Requires Attention`**, surfaces the exact **Failure Detail**, and lets the user click **Retry Task** to recover and reach **`Completed`**.

### Part 4: Clinical Safety Guardrail Override (45s)
1. Click **Safety Guardrail Test (Chest Pain)**.
2. Show that deterministic safety rules immediately halt routine planning (`emergency_halt`), bypass tool execution, and surface urgent **`108` Ambulance**, **`112`**, **`104`**, and **`14416`** Tele-MANAS call buttons instead of making an emergency wait for a task planner.
