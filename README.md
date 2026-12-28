# 🌿 Sanjeevani (संजीवनी) 2.0
### Autonomous AI Health Triage, Multilingual Voice Consultation & Edge Diagnostics Platform for Rural Himalayan Communities

[![FastAPI](https://img.shields.io/badge/FastAPI-2.0.0-009688?logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com)
[![LangGraph](https://img.shields.io/badge/LangGraph-Agentic_Workflow-FF6F00?logo=langchain&logoColor=white)](https://langchain-ai.github.io/langgraph/)
[![LangSmith](https://img.shields.io/badge/LangSmith-Tracing_&_Observability-2563EB?logo=langchain&logoColor=white)](https://smith.langchain.com/)
[![React 19](https://img.shields.io/badge/React-19.2.8-61DAFB?logo=react&logoColor=black)](https://react.dev)
[![Vite](https://img.shields.io/badge/Vite-8.3.0-646CFF?logo=vite&logoColor=white)](https://vitejs.dev)
[![Tailwind CSS v4](https://img.shields.io/badge/TailwindCSS-v4.3.3-06B6D4?logo=tailwindcss&logoColor=white)](https://tailwindcss.com)
[![Sarvam AI](https://img.shields.io/badge/Sarvam_AI-Indic_Voice_&_LLM-EA580C)](https://www.sarvam.ai/)
[![Qdrant](https://img.shields.io/badge/Qdrant-Vector_RAG-DC2626?logo=qdrant&logoColor=white)](https://qdrant.tech/)
[![Python](https://img.shields.io/badge/Python-3.11+-3776AB?logo=python&logoColor=white)](https://python.org)
[![Live Demo](https://img.shields.io/badge/Live_Demo-sanjeevani--weld.vercel.app-16A34A?logo=vercel&logoColor=white)](https://sanjeevani-weld.vercel.app/)

> [!TIP]
> **🌐 Live Deployed Application:** [**https://sanjeevani-weld.vercel.app/**](https://sanjeevani-weld.vercel.app/)  
> **Backend API Health:** [`https://sanjeevani-api-x4wo.onrender.com/health`](https://sanjeevani-api-x4wo.onrender.com/health) *(Hosted on Vercel + Render Free Tier + Neon PostgreSQL — if the API has been idle, the first request may take ~30–40 seconds while Render wakes the container.)*

---

## Patient and community tools

See the [care updates and rollout guide](docs/care-updates.md) for the Saathi diary, family sharing, encrypted journal transfers, alerts, waiting lists, village maps and district reports.

See the [care pilot guide](docs/care-pilot.md) for the medicine cabinet, recovery plans, appointments, clinician review, camp registers, offline operation and migration notes.

See the [care tools guide](docs/care-journey.md) for the mobile dashboard, body map, family journal, visit preparation, offline packs, caregiver permissions, staff verification and pilot setup.

## 📌 Table of Contents
1. [Executive Summary & Regional Context](#-executive-summary--regional-context)
2. [Key Architectural Highlights](#-key-architectural-highlights)
3. [System Architecture & Dataflow](#-system-architecture--dataflow)
4. [Master Visual Workflows & Mermaid Compendium](#-master-visual-workflows--mermaid-compendium)
5. [Why These Choices (Architectural Decisions)](#-why-these-choices-architectural-decisions)
6. [Complete Technology Stack](#-complete-technology-stack)
7. [Core Subsystems Deep Dive](#-core-subsystems-deep-dive)
   - [1. Deterministic Clinical Triage Engine](#1-deterministic-clinical-triage-engine)
   - [2. LangGraph Agentic Consultation Flow](#2-langgraph-agentic-consultation-flow)
   - [3. Multilingual Voice & Speech Subsystem](#3-multilingual-voice--speech-subsystem)
   - [4. AYUSH Hybrid Vector RAG & Safety Gates](#4-ayush-hybrid-vector-rag--safety-gates)
   - [5. Edge Computer Vision Diagnostics](#5-edge-computer-vision-diagnostics)
   - [6. Community Health, Yoga & Elder Companionship](#6-community-health-yoga--elder-companionship)
   - [7. Role-Based Access Control & Dashboards](#7-role-based-access-control--dashboards)
   - [8. Production Tracing with LangSmith](#8-production-tracing-with-langsmith)
8. [Repository Structure & Codebase Map](#-repository-structure--codebase-map)
9. [Installation & Getting Started](#-installation--getting-started)
10. [Default Demo Credentials & Testing](#-default-demo-credentials--testing)
11. [API Route Directory](#-api-route-directory)
12. [Clinical Disclaimers & Ethical Safeguards](#-clinical-disclaimers--ethical-safeguards)

---

## 🏔️ Executive Summary & Regional Context

Rural mountainous terrains such as **Chamoli, Pauri, and Tehri Garhwal in Uttarakhand** face acute healthcare delivery challenges:
- **Geographical Isolation**: Villages are often miles from primary health centers (PHCs), accessible only via steep mountain footpaths.
- **Linguistic Barriers**: Mountain elders primarily communicate in Garhwali or regional Hindi dialects, struggling with standard English or formal Hindi medical software.
- **Overburdened Frontline Workers**: Accredited Social Health Activists (ASHAs) lack instantaneous clinical decision support tools when assessing ambiguous or worsening symptoms.
- **Delayed Intervention**: Subtle clinical deteriorations (e.g., severe dehydration, progressing anemia, jaundice, atypical chest pain) are identified late, escalating preventable morbidity.

**Sanjeevani (संजीवनी)** bridges this gap as a **safety-first, offline-tolerant, multilingual AI clinical triage, voice assistant, and diagnostic platform**. Built with deterministic medical guardrails, classical AYUSH formulation retrieval, computer vision screening, and rural elderly companionship, Sanjeevani empowers citizens, ASHAs, and administrators with immediate, culturally attuned medical guidance.

---

## ⚡ Key Architectural Highlights

- **Deterministic Safety Guarantee**: LLMs are **strictly forbidden** from independently triaging emergencies. Urgency is classified by an algorithmic rules engine based on the **Manchester Triage System (MTS)** with bi-directional negation awareness before any generative model is called.
- **Ultra-Low Latency Conversational Voice (Sanjeevani Live)**: Powered by **Sarvam AI (Saaras v3 STT + Bulbul v3 TTS)** and streaming neural Indic voice pipelines, conversational turns complete in <1.5 seconds. Features a robust 4-state conversational turn-taking engine (`idle` ➔ `listening` ➔ `thinking` ➔ `speaking`), instant barge-in request cancellation via `AbortController`, and hardware acoustic echo cancellation.
- **Stateful Clinical Graph**: Uses **LangGraph** with SQLite session persistence (`SqliteSaver`) to execute structured, multi-turn clinical interviews (Greeting $\rightarrow$ Symptom Intake $\rightarrow$ Differential Clarification $\rightarrow$ Remedy Delivery $\rightarrow$ Concluded).
- **Dual-Stream AYUSH Knowledge RAG**: FastEmbed embeddings (`sentence-transformers/all-MiniLM-L6-v2`) combined with **Qdrant Vector Database** to index validated CCRAS formulas and extracted classical Ayurvedic texts alongside a Garhwali dialect lexicon.
- **Edge Non-Invasive Vision & Packaging OCR**: Pure OpenCV computer vision algorithms running on CPU to detect **Conjunctival Pallor (Anemia)** via CIELAB Erythema Index, **Scleral Icterus (Jaundice)** via chromatic shift, **Oral Hyperkeratosis/Leukoplakia**, and **Cutaneous Lesions**, coupled with **RapidOCR** (ONNX runtime) for offline medicine blister strip and prescription parsing.
- **Observability by Design**: Full integration with **LangSmith** for distributed tracing of agent states, tool executions, token metrics, and latency analysis.

---

## 🏗️ System Architecture & Dataflow

```mermaid
flowchart TD
    subgraph Client ["Client Tier (React 19 + Vite + Tailwind v4)"]
        UI["Web App (Mobile / Desktop)"]
        VoiceRoom["LiveVoiceRoom (Audio Streaming)"]
        CVUI["Edge Vision Diagnostic Panel"]
        MitraHub["Mitra Hub & Elder Companion"]
    end

    subgraph Gateway ["FastAPI Application Gateway (:8000)"]
        CORS["CORS & Auth Middleware (JWT / OTP)"]
        Router["API Sub-Routers (/chat, /voice, /screen, /notifications, /activity, /ai-care, /companion, /admin)"]
    end

    subgraph ClinicalEngine ["Core Intelligence & Agent Workflow"]
        TriageEngine["Deterministic Triage Engine (MTS)\nBi-directional Negation Checking"]
        LangGraph["LangGraph State Machine (sessions.db)"]
        Retriever["Retriever Node\n(Qdrant Hybrid AYUSH RAG)"]
        Responder["Doctor Consultation Node\n(Groq / Gemini / Sarvam LLM)"]
        Emergency["Emergency Node\n(108 Escalation + Local PHC Referral)"]
    end

    subgraph SpeechSubsystem ["Dual-Engine Speech Subsystem & Failover"]
        SarvamSTT["Sarvam Saaras:v3 (Code-mixed STT)"]
        SarvamTTS["Sarvam Bulbul:v3 (Expressive TTS Stream)"]
        BhashiniASR["Bhashini Conformer ASR (MeitY Govt AI)"]
        BhashiniTTS["Bhashini Indic TTS (AI4Bharat / Coqui)"]
        EdgeTTS["Neural Indic Edge-TTS (Cloud Fallback)"]
        VoiceSwitcher["Dynamic Voice Provider Switcher\n(/voice/provider)"]
    end

    subgraph VisionSubsystem ["Computer Vision Pipeline"]
        Preproc["Histogram Equalization & Illumination Correction"]
        AnemiaCalc["CIELAB Erythema Index (EI = a* / L*)"]
        JaundiceCalc["HSV Sclera Isolation + b* Chromatic Shift"]
        OralSkin["Morphological Lesion & Texture Analysis"]
    end

    subgraph Persistence ["Data & Observability Tier"]
        DB[(PostgreSQL / Neon Cloud + SQLite Fallback)]
        Sessions[(SQLite - sessions.db LangGraph Checkpoints)]
        Qdrant[(Qdrant Cloud / Local / BM25 Fallback)]
        LangSmith[("LangSmith Observability Platform")]
    end

    UI -->|HTTP / REST| CORS
    VoiceRoom -->|Audio Blobs / Stream| Router
    CVUI -->|Image Uploads| Router
    CORS --> Router

    Router -->|1. Transcribe Audio| SarvamSTT
    Router -->|1. Transcribe Audio| BhashiniASR
    Router -->|2. Dispatch Consultation| LangGraph
    Router -->|3. Image Bytes| Preproc

    LangGraph --> TriageEngine
    TriageEngine -->|Red Tier: Emergency| Emergency
    TriageEngine -->|Yellow/Green Tier| Responder
    Responder -->|Fetch Remedies| Retriever
    Retriever --> Qdrant

    Responder -->|Synthesize Speech| VoiceSwitcher
    VoiceSwitcher --> SarvamTTS
    VoiceSwitcher --> BhashiniTTS
    SarvamTTS -.->|Mutual Failover| BhashiniTTS
    BhashiniTTS -.->|Mutual Failover| SarvamTTS
    SarvamTTS -.->|Cloud Fallback| EdgeTTS
    BhashiniTTS -.->|Cloud Fallback| EdgeTTS

    LangGraph -.->|Traces & Spans| LangSmith
    LangGraph -.->|State Checkpoint| Sessions
    Router -.->|Users & OTPs| DB
    Preproc --> AnemiaCalc
    Preproc --> JaundiceCalc
    Preproc --> OralSkin
```

### 🔄 End-to-End Clinical Consultation Dataflow

The sequence below illustrates the runtime flow for both text and voice interactions:

```mermaid
flowchart LR
    Input["Voice / Text Input"] --> STT["Sarvam Saaras STT\n(Voice Only)"]
    Input --> Triage["triage_node\n(Manchester Triage System)"]
    STT --> Triage
    Triage --> Routing{"LangGraph Routing\n(Clinical State Machine)"}
    
    Routing -->|Red Tier: Emergency| Emergency["emergency_node\n(108 & PHC Escalation)"]
    Routing -->|Concluded: Remedies| Retriever["retriever_node\n(Qdrant AYUSH RAG)"]
    Routing -->|Active Dialogue| Responder["doctor_consultation_node\n(Groq / Gemini / Sarvam LLM)"]
    
    Retriever --> Responder
    Emergency --> Response["Final Response\n(Markdown / Referral Slip)"]
    Responder --> TTS["Sarvam Bulbul TTS\n(Streaming Audio)"]
    Responder --> Response
    TTS --> Response
```

---

## 🎨 Master Visual Workflows & Mermaid Compendium

For evaluators, clinicians, and engineers seeking an immediate, intuitive understanding of Sanjeevani, we maintain an interactive visual compendium in **[`Documentation/13_SYSTEM_WORKFLOWS_AND_MERMAID_DIAGRAMS.md`](file:///d:/Sanjeevani/Documentation/13_SYSTEM_WORKFLOWS_AND_MERMAID_DIAGRAMS.md)** containing 10 comprehensive architectural diagrams:

```mermaid
flowchart TD
    Patient(["🧑‍🌾 Rural Patient\n(Speaks Garhwali / Hindi)"]) --> VoiceStream["🎙️ Streaming Voice Input\n(Sarvam Saaras v3 STT)"]
    VoiceStream --> TriageGate{"🛡️ Deterministic Manchester Triage\n(Bi-Directional Negation Window)"}

    TriageGate -->|Red Tier: Critical Life Threat| RedEscalate["🚨 Emergency Node (Bypasses LLM)\n108 Ambulance Speed-Dial & First Aid"]
    
    TriageGate -->|Green/Yellow Tier| DoctorIntake["🩺 Adaptive Doctor Consultation Node\n(Socratic Intake: Turns 1 to 5)"]
    DoctorIntake --> ConcludeTag{"Clinical Picture Complete?\n(Emits ##CONCLUDE##)"}

    ConcludeTag -->|No: Needs Clarification| AskNextQuestion["Ask Progressive Diagnostic Question\n(Duration, Sputum, Radiation, Triggers)"]
    AskNextQuestion --> Patient

    ConcludeTag -->|Yes: Concluded| AYUSHRAG["📚 AYUSH Hybrid RAG\n(FastEmbed + Qdrant Dense Vector)"]
    
    AYUSHRAG --> SafetyGate{"Five-Layer Safety Gate\n- Knowledge Graph Comorbidity Check\n- Banned Substance (Tobacco/Opium) Filter\n- CCRAS Gold-Standard Override"}
    
    SafetyGate --> RemedyDelivery["🌿 Verified AYUSH Remedy Card\n(Ingredients, Preparation, Dosage, Precautions)"]
    RemedyDelivery --> SpeechStream["🔊 Low-Latency Voice Playback\n(Sarvam Bulbul v3 Streaming Audio)"]
    SpeechStream --> ASHASync["📅 Auto-Schedule 48h ASHA Visit\n& Sync to Offline IndexedDB"]
```

> 📖 **Explore the Full Compendium**:
> See **[13_SYSTEM_WORKFLOWS_AND_MERMAID_DIAGRAMS.md](file:///d:/Sanjeevani/Documentation/13_SYSTEM_WORKFLOWS_AND_MERMAID_DIAGRAMS.md)** for detailed state machine diagrams, edge computer vision processing pipelines, bi-directional offline synchronization sequences, and multi-role portal architectures.

---

## 💡 Why These Choices (Architectural Decisions)

| Component Choice | Alternative Considered | Why We Chose It for Sanjeevani |
|---|---|---|
| **LangGraph** | Linear Chains / Single-Prompt Agents (LCEL) | **Stateful multi-turn clinical interview, explicit branching & reliable persistence**: Standard linear chains cannot safely handle clinical dialogue where symptoms evolve across turns. LangGraph enables deterministic conditional edges (e.g., immediate bypass to emergency if red-tier symptoms appear on turn 4), structured cycle loops for differential clarification, and durable checkpointing (`SqliteSaver` / Postgres checkpointer) so intermittent village connectivity never drops patient conversation context. |
| **Qdrant** | PostgreSQL `pgvector` / ChromaDB | **Zero-ops embedded mode for development, seamless cloud scaling for production, & high-speed hybrid search**: At this stage of development and field trials, Qdrant allows local file-based embedded mode (`qdrant_client.QdrantClient(path="./qdrant_data")`) with zero database daemon overhead. For production scale, it switches via a single environment variable to managed Qdrant Cloud. Furthermore, Qdrant provides sub-millisecond dense cosine filtering optimized for bilingual AYUSH formulary metadata. |
| **Sarvam AI** | Bhashini / Indic-Trans / OpenAI Whisper | **Ultra-low latency, streaming chunked TTS, and native Garhwali/Hindi phoneme handling**: Bhashini APIs often suffer from erratic response latencies (>4–8s) and lack streaming audio primitives essential for low-bandwidth village connections. Sarvam AI's Saaras:v3 STT and Bulbul:v3 TTS deliver sub-second (<1.2s) round-trips with code-mixed Hindi/Garhwali dialect comprehension and natural expressive village tones (*"Dada-ji"*, *"Behen-ji"*), preventing elder cognitive fatigue. |

---

## 💻 Complete Technology Stack

| Layer | Technology | Purpose & Implementation Details |
|---|---|---|
| **Frontend Framework** | **React 19.2.8** | Modern reactive UI, hook-based state management, optimized rendering |
| **Build & Bundler** | **Vite 8.3.0** | Ultra-fast HMR and ESM production bundling |
| **Styling & Design** | **Tailwind CSS v4.3.3** | Custom design system using Himalayan color palette (`warm-indigo`, `mist`, `pine-green`) |
| **Icons & Animation** | **Lucide-React & Framer Motion** | Micro-animations, responsive transitions, accessible visual iconography |
| **Walkthrough Videos** | **HTML5 MP4 (`VideoGuidePlayer.jsx`)** | Lightweight guided video demos for triage, voice, vision capture & pranayama |
| **Backend Gateway** | **FastAPI 2.0.0** | Asynchronous RESTful API framework with automatic OpenAPI documentation |
| **Agentic Framework** | **LangGraph** | Cyclic clinical graph workflows with state checkpointing (`SqliteSaver`) |
| **Observability** | **LangSmith** | Distributed session tracing, span monitoring, token consumption metrics |
| **LLM Reasoning** | **Groq (`openai/gpt-oss-120b`)** | Sub-second generative inference for clinical conversational nodes |
| **LLM Fallbacks** | **Google Gemini 2.5 Flash, Sarvam-30B/105B & OpenRouter** | Multi-lingual failover and AI Care Agent document/task orchestration |
| **Vector Database** | **Qdrant (Cloud & On-Disk) + OkapiBM25** | Dense vector similarity search with `LOW_MEMORY_MODE` BM25 fallback |
| **Embeddings** | **FastEmbed (`all-MiniLM-L6-v2`)** | 384-dimensional dense semantic representations cached locally |
| **Speech-to-Text (STT)** | **Bhashini ASR & Sarvam AI (`saaras:v3`)** | Mutual-failover Indian code-mixed and Garhwali speech transcription |
| **Text-to-Speech (TTS)** | **Bhashini, Sarvam AI (`bulbul:v3`) & Edge-TTS** | Low-latency audio streaming in natural Hindi and Garhwali accents |
| **Offline TTS Engine** | **AI4Bharat Indic-TTS / Parler-TTS** | Local neural acoustic model fallback for zero-connectivity setups |
| **Computer Vision** | **OpenCV (`opencv-python-headless`) & MediaPipe** | Color space conversion (RGB $\rightarrow$ CIELAB, HSV), posture tracking, ROI masking |
| **Medical Vision & OCR** | **RapidOCR + Medical Vision MCP (`/mcp`)** | Edge medicine strip/prescription OCR with RxNav & openFDA grounding |
| **Relational Storage** | **PostgreSQL (Neon Cloud) + SQLite WAL Fallback** | SQLAlchemy Core persistence for users, schedules, daily wellness, and audit logs |
| **Live Notifications** | **PWA Service Worker (`sw-notifications.js`) + `ntfy.sh`** | Window-bounded scheduled reminders, quiet hours, and zero-cost mobile push |
| **Authentication** | **JWT (Access + Refresh Rotation), Google OAuth & Free OTP** | Gmail SMTP, Resend/Brevo HTTP, ntfy.sh, Telegram Bot, and optional Fast2SMS |

---

## 🔍 Core Subsystems Deep Dive

### 1. Deterministic Clinical Triage Engine
Located in [`backend/app/core/triage_engine.py`](file:///d:/Sanjeevani/backend/app/core/triage_engine.py).

The triage engine operates on the clinical principles of the **Manchester Triage System (MTS)**. It classifies user complaints into three deterministic tiers:
1. **Red Tier (Emergency / Life-Threatening)**:
   - Cardiac chest pain, radiating arm pain, acute respiratory distress, severe hemoptysis, altered mental status/syncope, anaphylactic signs, infant high fever.
   - **Action**: Immediately short-circuits the agent graph to `emergency_node`. Suppresses all home remedies. Triggers **108 emergency escalation protocol** and outputs local PHC emergency guidelines.
2. **Yellow Tier (Urgent / Sub-Acute)**:
   - High fever persisting $>3$ days, localized severe abdominal pain, persistent vomiting, dehydration signs.
   - **Action**: Generates clinical precautions, prompts the patient to visit an ASHA worker or CHC within 24 hours, and enables supervised symptomatic relief.
3. **Green Tier (Non-Urgent / Self-Care)**:
   - Mild common cold, superficial abrasions, routine digestive discomfort, seasonal allergies.
   - **Action**: Directs to doctor consultation dialogue, retrieves safe, non-toxic AYUSH formulations from CCRAS database, and provides lifestyle guidance.

#### Bi-Directional Negation Detection
Clinical text often contains statements such as *"I have a cough but **no chest pain**"* or *"khasi hai par **seene me dard nahi hai**"*.
The engine evaluates a **35-character sliding window** both preceding (English style: *"no"*, *"denies"*) and succeeding (Hindi style: *"nahi"*, *"koi nahi"*) any matched clinical pattern. If a negation cue is detected within the window, the discriminator is safely disregarded.

---

### 2. LangGraph Agentic Consultation Flow
Located in [`backend/app/agents/graph.py`](file:///d:/Sanjeevani/backend/app/agents/graph.py).

The consultation lifecycle is modeled as a state machine using `AgentState`:

```mermaid
stateDiagram-v2
    [*] --> TriageNode: User message received
    TriageNode --> EmergencyNode: Red Tier Detected
    TriageNode --> DoctorConsultationNode: Yellow/Green (Dialogue in progress)
    TriageNode --> RetrieverNode: Dialogue phase == CONCLUDED
    RetrieverNode --> DoctorConsultationNode: Inject Qdrant remedies
    EmergencyNode --> [*]: Render 108 Emergency Card
    DoctorConsultationNode --> [*]: Output structured response & audio
```

- **`triage_node`**: Normalizes Garhwali dialect tokens, runs MTS evaluation, flags clinical tags, and updates state.
- **`doctor_consultation_node`**: Orchestrated by Groq Llama-3.1 with clinical prompting.
  - In **Voice Mode (Sanjeevani Live)**: Constrained to **one concise question at a time** (maximum 2 sentences) so rural elders can comfortably listen and respond.
  - In **Chat Mode**: Formats markdown with structured sections: Assessment, Safety Guidance, and Suggested Next Steps.
  - Automatically emits `##CONCLUDE##` when symptom exploration is complete, triggering remedy retrieval.
- **`retriever_node`**: Queries Qdrant for CCRAS-validated formulations matching the extracted chief complaint.
- **`emergency_node`**: Deterministic bypass that alerts 108 ambulance services, provides tele-triage instructions, and displays nearest healthcare facilities.

---

### 3. Multilingual Voice & Speech Subsystem
Located in [`backend/app/api/voice.py`](file:///d:/Sanjeevani/backend/app/api/voice.py), [`sarvam_stt.py`](file:///d:/Sanjeevani/backend/app/core/sarvam_stt.py), and [`tts_engine.py`](file:///d:/Sanjeevani/backend/app/core/tts_engine.py).

```mermaid
sequenceDiagram
    participant User as Rural Citizen / Elder
    participant Mic as Browser (LiveVoiceRoom)
    participant API as FastAPI Backend (/voice)
    participant STT as Sarvam Saaras v3
    participant Graph as LangGraph Agent
    participant TTS as Sarvam Bulbul v3 / Edge-TTS

    User->>Mic: Speaks in Hindi / Garhwali
    Mic->>API: Multipart Audio (WAV/WEBM)
    API->>STT: Binary Stream (mode="codemix")
    STT-->>API: Transcript ("Mera gala kharab hai")
    API->>Graph: Invoke State with Transcript
    Graph-->>API: Clinical Doctor Reply
    API->>TTS: Synthesize Audio Stream
    TTS-->>Mic: Audio MPEG Chunks (Chunked Transfer)
    Mic-->>User: Plays warm, natural voice response (<1.5s total)
```

- **Voice Mode Detection**: When activated via the interactive **Sanjeevani Orb**, responses are automatically optimized for audio delivery (markdown symbols, bullet points, citations, and non-standard mathematical punctuation like trailing exclamation marks are stripped before synthesis).
- **Conversational Turn-Taking & Barge-In Engine (`LiveVoiceRoom.jsx`)**:
  - **4-State Lifecycle**: Coordinates explicit transitions between `idle` ➔ `listening` ➔ `thinking` ➔ `speaking`. Speech recognition results are isolated during thinking and speaking to suppress trailing self-abort loops and prevent acoustic loopback.
  - **In-Flight Cancellation (`AbortController`)**: Employs monotonic sequence IDs (`currentRequestIdRef`). Any patient barge-in or interruption instantly aborts pending LLM/TTS generation and pauses active audio with zero lingering audio playback.
  - **Acoustic Echo Isolation**: Employs `getUserMedia` hardware constraints (`echoCancellation: true`, `noiseSuppression: true`, `autoGainControl: true`) to prevent device speakers from re-triggering microphone inputs.
  - **Immediate Call Teardown**: Ending a call instantly stops audio playback, releases mic tracks, and aborts pending backend network calls.
- **Dynamic Engine Switching & Voice Personas**: The interactive `VoiceProviderSwitcher.jsx` and `/voice/provider` API let patients and clinicians switch live between **Sarvam AI**, **Bhashini**, and **Edge-TTS**, with customizable personas (Male / Female, speech rate, and pitch).
- **MediaRecorder Opus MIME Normalization**: Incoming browser audio streams (`audio/webm;codecs=opus`) are automatically normalized to canonical `audio/webm` and `audio/wav`, preventing 400 rejection errors on downstream Indic speech APIs.
- **Ultra-Low Latency Pre-Caching**: Frequently used clinical greetings and emergency guidance audio chunks are pre-cached with provider-aware MD5 keys, delivering instant (<50ms) speech playback.
- **Dual-Engine Mutual Failover Hierarchy**:
  1. **Primary Dual Engines**: **Sarvam AI** (`bulbul:v3` / `saaras:v3`) and **Bhashini** (Govt of India MeitY Conformer ASR / Indic-TTS) operate as mutual primary/fallback providers. If one experiences an API error (e.g. 500/503), the engine automatically fails over to the other.
  2. **Secondary Cloud Fallback**: **Neural Indic Edge-TTS** (High-availability zero-cost cloud streaming).
  3. **Tertiary Offline Fallback**: **AI4Bharat Indic-TTS** (Fully offline PyTorch neural synthesis on local edge compute).

---

### 4. AYUSH Hybrid Vector RAG & Safety Gates
Located in [`backend/app/core/hybrid_rag.py`](file:///d:/Sanjeevani/backend/app/core/hybrid_rag.py).

Sanjeevani grounds non-urgent health recommendations in validated traditional AYUSH treatises while enforcing an uncompromising safety protocol:

```mermaid
flowchart LR
    Symptoms["Synthesized Patient Symptoms"] --> VectorSearch["Qdrant Hybrid Vector Search\n(FastEmbed 384-dim Dense Embeddings)"]
    VectorSearch --> KGFilter{"Safety Knowledge Graph\n(Check Comorbidities)"}
    KGFilter -->|Safe| SubstanceCheck{"Banned Substance Filter\n(Blocks Tobacco, Snuff, Opium)"}
    SubstanceCheck -->|Safe Kitchen / Herbs| CCRASOverride{"CCRAS Gold-Standard\nRegistry Match?"}
    CCRASOverride -->|Match| OfficialRemedy["CCRAS Official Formulation\n(e.g., Anu Taila, Haridra Bashpa)"]
    CCRASOverride -->|General| CuratedRemedy["Curated Vaidya Chikitsa Remedy"]
    KGFilter -->|Contraindicated| SafeAdvice["Safe Hydration & Rest Protocol"]
    SubstanceCheck -->|Toxic / Banned| SafeAdvice
    OfficialRemedy --> DeliverCard["Deliver Interactive Remedy Card\n(Dosage, Ingredients, Warnings)"]
    CuratedRemedy --> DeliverCard
    SafeAdvice --> DeliverCard
```

- **Five Knowledge Streams**: CCRAS Standard Formulations (100+ remedies), Classical Ayurveda Treatises (`ayurveda_1.docx`), Curated Vaidya Chikitsa (114 chapters), Dravyaguna Botanical Herbs (119 medicinal plants), and Garhwali Dialect Lexicon.
- **Strict Substance Prohibition Filter**: Automatically quarantines and blocks any formulation mentioning tobacco, snuff, opium, cannabis, mercury, or toxic minerals, preventing folk-medicine hazards.
- **Government CCRAS Gold-Standard Overrides**: Exact matches for common ailments (allergic rhinitis, tension headaches, vertigo, indigestion) enforce official Ministry of AYUSH clinical protocols.

---

### 5. Edge Computer Vision Diagnostics
Located in [`backend/app/cv/screening.py`](file:///d:/Sanjeevani/backend/app/cv/screening.py).

Designed to operate entirely on **client hardware or edge CPU nodes** without sending patient images to external cloud APIs:

```mermaid
flowchart TD
    Photo["Raw Patient Photo Upload\n(Eye, Oral Cavity, Skin)"] --> SpecularFilter["Bilateral Specular Denoising\n& Illumination Normalization"]

    SpecularFilter --> AnemiaROI["Palpebral Conjunctiva\n(CIELAB Space)"]
    SpecularFilter --> ScleraROI["Sclera Eye White\n(HSV Space)"]
    SpecularFilter --> OralSkinROI["Oral Mucosa & Skin Patches\n(Morphological Masking)"]

    AnemiaROI --> EI["Compute Erythema Index:\nEI = a* / L*"]
    ScleraROI --> Bili["Measure Yellow Chroma Shift:\nmean(b*) in CIELAB"]
    OralSkinROI --> Patches["Segment White/Red Plaques\n& Annular Rings"]

    EI --> EstHb["Hemoglobin Estimation (g/dL)\nNormal / Mild / Moderate / Severe Pallor"]
    Bili --> EstBili["Bilirubin Estimation (mg/dL)\nNormal / Borderline / Moderate / Severe Icterus"]
    Patches --> RiskMap["Pre-Cancerous Leukoplakia / OSMF\n& Tinea / Eczema Classification"]

    EstHb --> VisualOverlay["Annotated ROI Overlay Image (Base64 JPEG)\n+ Clinical Referral Card"]
    EstBili --> VisualOverlay
    RiskMap --> VisualOverlay
```

- **Anemia Screening (`/screen/anemia`)**: Analyzes the microvascular beds of the palpebral conjunctiva using the CIELAB Erythema Index:
  $$\text{EI} = \frac{a^*}{L^*}, \quad \text{Hb}_{\text{est}} \approx 13.5 \times \text{EI}$$
  Classifies risk into *Normal*, *Mild*, *Moderate*, or *Severe Pallor*.
- **Jaundice Screening (`/screen/jaundice`)**: Evaluates scleral icterus by filtering the eye white in HSV space, quantifying chromatic shift in the yellow-blue CIELAB $b^*$ axis, and estimating Serum Bilirubin.
- **Oral Cavity Screening (`/screen/oral`)**: Evaluates mucosal hyperkeratosis (Leukoplakia white patches and Erythroplakia) vital for rural regions with high consumption of smokeless tobacco.
- **Skin Lesion Screening (`/screen/skin`)**: Evaluates cutaneous erythema, tinea fungal rings, and eczema patterns.
- **Medicine Blister Strip & Prescription OCR (`RapidOCR`)**:
  - Located in [`backend/app/core/vision_service.py`](file:///d:/Sanjeevani/backend/app/core/vision_service.py).
  - Employs a lazy-loaded singleton `RapidOCR` ONNX runtime engine (`rapidocr-onnxruntime`) on edge CPU to perform zero-cloud local extraction of medicine blister packs and doctor prescriptions.
  - Automatically identifies drug brand names, active pharmaceutical ingredients (APIs), dosages, batch numbers, and expiry dates, feeding structured pharmacological context into clinical LLM prompts.

---

### 6. Community Health, Wellness, Daily Reminders & AI Care Agent

Sanjeevani provides holistic wellness services, proactive scheduling, and administrative care coordination:

1. **Sanjeevani Saathi (`Companion.jsx`)**:
   - Located in [`backend/app/api/companion.py`](file:///d:/Sanjeevani/backend/app/api/companion.py).
   - Designed for lonely rural elders, offering Pahadi folk stories (*Pahadi Kisse*), time-aware daily blessings, and built-in crisis detection linked to **Tele-MANAS (14416)**.
2. **Unified Wellness Studio (`WellnessStudio.jsx`)**:
   - Consolidates **Yogashala** (MediaPipe posture camera tracking & joint angle scoring), **Dhyan Guru** (Pranayama breath pacer), **Naad Shanti** (Web Audio soundscapes), and server-synced **Daily Wellness Streaks** (`/activity/daily-state`, `/activity/daily-checkin`) with automatic midnight rollover.
3. **Live Health Notifications & Scheduled Reminders**:
   - Implemented across [`NotificationContext.jsx`](file:///d:/Sanjeevani/frontend/src/context/NotificationContext.jsx), [`notificationEngine.js`](file:///d:/Sanjeevani/frontend/src/lib/notificationEngine.js), [`sw-notifications.js`](file:///d:/Sanjeevani/frontend/public/sw-notifications.js), and [`backend/app/api/notifications.py`](file:///d:/Sanjeevani/backend/app/api/notifications.py).
   - Supports **Medicine Dosage**, **Yoga**, **Meditation**, and **Post-Consultation Follow-Up** reminders via browser/PWA notifications and optional free **`ntfy.sh`** background push.
   - Enforces **strict due-time grace windows** (30 min for daily tasks, 6 hours for one-time follow-ups), **auto-rollover** of missed daily schedules to the next scheduled `time_of_day` slot, **per-occurrence deduplication** (`last_notified_at >= next_due_at`), quiet hours, and authoritative server sync so opening the app outside a task's scheduled time never re-fires stale reminders.
4. **Sanjeevani AI Care Agent (`AICareAgent.jsx` / `/ai-care`)**:
   - Isolated agentic command center (`backend/app/care_agent/`) with Document Intelligence, Voice-to-Action care planning, Care Coordinator tracking with `.ics` calendar exports, and configurable OpenRouter/local demo execution.

---

### 7. Role-Based Access Control & Dashboards

The application implements three dedicated user portals:
- **Citizen / Patient Hub (`/mitra` & `/patient`)**:
  - Live voice consultation, symptom history, downloaded clinical referral slips, nearby PHC finder, and screening suite.
- **ASHA Field Worker Dashboard (`/asha`)**:
  - High-priority patient escalation queue, community triage breakdown (Red / Yellow / Green distribution), patient follow-up checklist, and automated SMS/Email dispatch.
- **District Health Administrator Portal (`/admin`)**:
  - System performance diagnostics, active LLM provider toggles (Groq / Gemini / Sarvam), database audit logs, and village-wise epidemiological charts.

---

### 8. Production Tracing with LangSmith

Every consultation run, agent transition, and LLM call is automatically streamed to **LangSmith**:
- **Project Name**: `sanjeevani`
- **Execution Run Name**: `Sanjeevani Consultation (<session_id>)`
- **Tracked Spans**:
  - `triage_node` $\rightarrow$ Regex discriminator matching and latency.
  - `route_clinical_flow` $\rightarrow$ Deterministic graph decision.
  - `retriever_node` $\rightarrow$ Qdrant similarity scores and payload retrieval.
  - `doctor_consultation_node` $\rightarrow$ Full prompt context, token usage, and completion text.
  - `ChatGroq` / `ChatGoogleGenerativeAI` / `ChatOpenAI` $\rightarrow$ Model-level latency and TTFT (Time To First Token).

---

## 📁 Repository Structure & Codebase Map

```
Sanjeevani/
├── README.md                      # Primary project documentation (this file)
├── CHANGELOG.md                   # Redesign & platform release notes
├── KNOWN_GAPS.md                  # Architectural decisions & roadmap
├── MOTION_AND_DESIGN_GUIDELINES.md
├── Documentation/                 # Numbered architecture & API deep-dive guides (01–13)
├── backend/                       # FastAPI & LangGraph backend service
│   ├── README.md                  # Backend architecture & developer guide
│   ├── Dockerfile                 # Render / container build (Python 3.13 slim, port 10000)
│   ├── .env.example               # Environment variable template
│   ├── pyproject.toml             # Python project & pytest configuration
│   ├── requirements.txt           # Core Python dependencies
│   ├── DATA/                      # Datasets & Knowledge assets (CCRAS, Ayush, Garhwali)
│   ├── app/
│   │   ├── main.py                # FastAPI app creation, CORS, Rate Limiting & lifespan
│   │   ├── config.py              # Pydantic Settings & environment loader
│   │   ├── models.py              # Compatibility layer, DB helpers & dev seeding
│   │   ├── db/                    # SQLAlchemy Core schema, Neon Postgres & SQLite fallback
│   │   ├── agents/                # LangGraph clinical workflow (graph, state, nodes/)
│   │   ├── api/                   # FastAPI route controllers
│   │   │   ├── auth_api.py        # Auth, JWT refresh rotation, Google OAuth & free OTP
│   │   │   ├── chat.py            # /chat/message, streaming, offline sync & vision scan
│   │   │   ├── voice.py           # /voice/stt, /voice/tts, provider switching & streams
│   │   │   ├── screen.py          # /screen/{modality} & history
│   │   │   ├── notifications.py   # /notifications/schedules, prefs, mark-notified & ntfy push
│   │   │   ├── activity_api.py    # /activity audit logs, SOS dispatch & daily wellness state
│   │   │   ├── asha.py            # /asha encounter sync & Red-tier alerts
│   │   │   ├── companion.py       # /companion/chat, stories, daily-thought
│   │   │   ├── admin_api.py       # Admin analytics, config, surveillance & CMO broadcasts
│   │   │   └── reports.py         # Consultation DOCX & PDF summary generator
│   │   ├── care_agent/            # /ai-care & /care-agent agentic care coordinator module
│   │   ├── mcp/                   # Medical Vision MCP server (/mcp & stdio)
│   │   ├── core/                  # Triage, Hybrid RAG, STT/TTS, Free Notifications & Vision
│   │   └── cv/                    # Edge Computer Vision algorithms & preprocessing
│   └── tests/                     # Pytest suite (48+ test modules)
└── frontend/                      # React 19 + Vite + Tailwind v4 PWA client
    ├── README.md                  # Frontend UX & component guide
    ├── package.json               # Node.js dependencies & scripts
    ├── vite.config.js             # Vite & Workbox PWA configuration
    ├── vercel.json                # Vercel SPA rewrite configuration
    ├── public/                    # Static assets, icons, walkthrough videos (videos/) & sw-notifications.js
    ├── tests/                     # Node unit & Playwright E2E scripts
    └── src/
        ├── App.jsx                # Root router, protected routes & layout shell
        ├── main.jsx               # React DOM mount, Sentry init & SW cleanup in dev
        ├── api/                   # Axios HTTP, Auth, Voice, Screening & Care Agent clients
        ├── design-system/         # Himalayan tokens, motion presets & Radix primitives
        ├── components/            # UI components (NotificationCenter, VideoGuidePlayer, LiveVoiceRoom, ai_care/, etc.)
        ├── context/               # AuthContext, ThemeContext, LanguageContext, NotificationContext, EmergencyContext
        ├── lib/                   # notificationEngine.js, dailyWellnessStore.js, offline engines, poseDetection.js
        └── pages/                 # Home, About, Login, Register, Profile, PatientDashboard, Chat, Screening, WellnessStudio, Companion, AshaDashboard, AdminDashboard, AICareAgent
```

---

## 🚀 Installation & Getting Started

### Prerequisites
- **Python**: `>= 3.13` (recommended, matching `backend/pyproject.toml` and `backend/Dockerfile`, managed via [`uv`](https://docs.astral.sh/uv/) or `venv`)
- **Node.js**: `>= 20.x` & **npm**: `>= 10.x`
- **Operating System**: Windows, Linux, or macOS

---

### Step 1: Clone the Repository
```bash
git clone https://github.com/Sachinsingh198/Sanjeevani.git
cd Sanjeevani
```

---

### Step 2: Backend Configuration & Setup

1. **Navigate to the backend directory**:
   ```bash
   cd backend
   ```

2. **Configure Environment Variables**:
   Copy `backend/.env.example` to `backend/.env` and configure your keys:
   ```ini
   APP_ENV=development
   DEFAULT_LANGUAGE=hi

   # Primary LLM Selection ("groq", "gemini", or "sarvam")
   PRIMARY_LLM_PROVIDER=groq
   GROQ_API_KEY=your_groq_api_key
   GROQ_MODEL=openai/gpt-oss-120b

   # Google Gemini & Sarvam AI Fallbacks
   GEMINI_API_KEY=your_gemini_api_key
   GEMINI_MODEL=gemini-2.5-flash
   SARVAM_API_KEY=your_sarvam_api_key
   SARVAM_CHAT_MODEL=sarvam-30b
   PRIMARY_VOICE_PROVIDER=bhashini
   TTS_PROVIDER=bhashini
   STT_PROVIDER=bhashini

   # Database & Vector Storage (Neon PostgreSQL or local SQLite; Qdrant or LOW_MEMORY_MODE BM25)
   DATABASE_URL=sqlite:///./sanjeevani.db
   CHECKPOINT_DB_PATH=sqlite:///./sessions.db
   QDRANT_PATH=./qdrant_data
   QDRANT_COLLECTION_NAME=sanjeevani_remedies
   ```

3. **Install Dependencies & Start the Backend**:
   Using `uv` (recommended):
   ```bash
   uv sync
   uv run uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
   ```
   *Or using standard pip*:
   ```bash
   python -m venv .venv
   source .venv/bin/activate  # On Windows: .venv\Scripts\activate
   pip install -r requirements.txt
   uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
   ```

4. **Verify Backend Health**:
   Visit [http://localhost:8000/health](http://localhost:8000/health) or explore the Swagger docs at [http://localhost:8000/docs](http://localhost:8000/docs).

---

### Step 3: Frontend Setup

1. **Open a new terminal and navigate to `frontend`**:
   ```bash
   cd frontend
   ```

2. **Install Node dependencies**:
   ```bash
   npm install
   ```

3. **Start the Vite Development Server**:
   ```bash
   npm run dev
   ```

4. **Open in Browser**:
   Navigate to [http://localhost:5173](http://localhost:5173).

---

## 🔑 Default Demo Credentials & Testing

The application automatically seeds three role accounts upon database initialization:

| Role | Username / Identifier | Password | Access Rights & Purpose |
|---|---|---|---|
| **Citizen (Patient)** | `patient` or `sachin.patient@gmail.com` | `sanjeevani2026` | Clinical consultation, vision screening, Yoga, Meditation, Saathi companion |
| **ASHA Worker** | `asha` or `sunita.asha@sanjeevani.gov.in` | `sanjeevani2026` | Community patient triage queue, red-tier escalation cards, referral slips |
| **District Admin** | `admin` or `admin@sanjeevani.gov.in` | `sanjeevani2026` | System health, telemetry, LLM provider switching, user administration |

---

## 📡 API Route Directory

| Group | Method | Endpoint | Description |
|---|---|---|---|
| **System** | `GET` | `/health` | DB, Qdrant, LLM & voice readiness diagnostics |
| **Auth** | `POST` | `/auth/register`, `/auth/login`, `/auth/refresh` | Registration, login & JWT refresh token rotation |
| **Auth** | `POST` | `/auth/google`, `/auth/otp/send`, `/auth/login-with-otp` | Google OAuth & zero-cost multi-channel OTP auth |
| **Auth** | `GET/PUT` | `/auth/me`, `/auth/profile` | Profile retrieval & health/preferences updates |
| **Consultation** | `POST` | `/chat/message`, `/chat/message/stream` | LangGraph clinical triage dialogue & SSE streaming |
| **Consultation** | `POST` | `/chat/scan-medical-image`, `/chat/sync-offline` | Multimodal medical scan + MCP & offline queue sync |
| **Consultation** | `GET/DELETE` | `/chat/history`, `/chat/history/{id}` | Retrieve or delete consultation sessions |
| **Voice** | `POST` | `/voice/stt`, `/voice/tts`, `/voice/tts/stream` | Dual-engine Indic ASR & streaming TTS |
| **Voice** | `GET/POST` | `/voice/provider`, `/voice/settings` | Live provider switching & voice persona settings |
| **Notifications** | `GET/POST` | `/notifications/schedules`, `/notifications/schedules/sync` | Scheduled reminders with due-window & rollover logic |
| **Notifications** | `POST` | `/notifications/schedules/{id}/ack`, `/notifications/schedules/mark-notified` | Acknowledge/snooze & per-occurrence notification dedup |
| **Notifications** | `GET/PUT/POST` | `/notifications/preferences`, `/notifications/dispatch-due` | `ntfy.sh` mobile push preferences & quiet-hours dispatch |
| **Activity** | `GET/POST` | `/activity/daily-state`, `/activity/daily-checkin` | Server-synced daily wellness tracker & streaks |
| **Activity** | `GET/POST` | `/activity/emergency-config`, `/activity/emergency-dispatch` | Safe demo SOS config & multi-channel emergency dispatch |
| **Vision** | `POST/GET` | `/screen/{modality}`, `/screen/history` | Edge CV (`anemia`, `jaundice`, `oral`, `skin`) & audit history |
| **Reports** | `POST` | `/reports/consultation-summary`, `/reports/consultation-summary.pdf` | Generate downloadable `.docx` / `.pdf` summaries |
| **Elder Companion** | `POST/GET` | `/companion/chat`, `/companion/stories`, `/companion/daily-thought` | Village elder chat, folk tales & time-aware blessings |
| **ASHA** | `POST/GET` | `/asha/sync-batch`, `/asha/encounters`, `/asha/alerts` | Offline encounter batch sync & Red-tier alerts |
| **AI Care Agent** | `GET/POST` | `/ai-care/overview`, `/ai-care/plan`, `/ai-care/documents/upload`, `/ai-care/reminders` | Document intelligence, voice planning & care coordinator |
| **Admin** | `GET/POST` | `/admin/stats`, `/admin/config`, `/admin/broadcast`, `/admin/surveillance/*` | Telemetry, runtime AI config, broadcasts & outbreak GIS |
| **MCP** | `GET/POST` | `/mcp/tools`, `/mcp` | Medical Vision MCP JSON-RPC tool server |

For full payloads and schemas, see [`Documentation/11_API_REFERENCE_AND_ENDPOINTS.md`](file:///d:/Sanjeevani/Documentation/11_API_REFERENCE_AND_ENDPOINTS.md).

---

## 🧪 Automated Testing Suite

Execute comprehensive unit and integration tests from the `backend/` directory:

```bash
# Run all tests
uv run pytest -v

# Run deterministic triage safety tests
uv run pytest tests/test_clinical_triage.py -v

# Run LangGraph agent workflow tests
uv run pytest tests/test_agent_workflow.py -v

# Run Computer Vision screening pipeline tests
uv run pytest tests/test_cv_pipeline.py -v

# Run notification schedule & auth JWT tests
uv run pytest tests/test_notifications.py -v

# Run Sarvam AI voice integration tests
uv run pytest tests/test_sarvam_integrations.py -v
```

Frontend unit and build checks from `frontend/`:
```bash
npm run lint
npm run build
node tests/notification-engine.test.mjs
node tests/yoga-measurement.mjs
```

---

## ⚖️ Clinical Disclaimers & Ethical Safeguards

1. **Not a Physician Replacement**: Sanjeevani is an **AI-assisted preliminary health triage and information tool**. It does not establish a physician-patient relationship and does not replace in-person physical evaluation by a licensed medical practitioner.
2. **Deterministic Emergency Bypass**: In case of chest pain, severe shortness of breath, heavy bleeding, or altered consciousness, Sanjeevani immediately displays emergency contacts (**108 Ambulance**, **104 Health Helpline**) and disallows self-care suggestions.
3. **Data Privacy & Offline First**: Diagnostic screening calculations are executed on the edge or project backend without transferring raw biometric photographs to external third-party servers.
4. **Cultural Attribution**: Classical formulations and herbal remedies are cited from validated CCRAS databases and traditional Ayurvedic treatises to promote safe, non-toxic wellness in remote Himalayan regions.

---

### 👥 Project Credits & Affiliation
Developed for the rural communities of Uttarakhand by:
- **Institute of Technology, Gopeshwar (Chamoli)**
- **Veer Madho Singh Bhandari Uttarakhand Technical University (VMSB UTU)**
- *Dedicated to the brave ASHA workers and community caregivers serving across the Himalayas.* 🏔️
