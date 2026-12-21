"""One graph entry and a separate, nonclinical response path."""
import json
import re

from langchain_core.messages import HumanMessage, SystemMessage

from app.agents.nodes import responder_node as provider
from app.agents.nodes.triage_node import bhashini_engine
from app.agents.state import AgentState
from app.core.dialogue_manager import extract_requested_language, is_language_request
from app.core.intent import CORRECTION, HELLO, IDENTITY, OTHER, WELL, decision, resolve
from app.core.turn_safety import Screen, normalize, screen


MODES = {
    "HEALTH_EDUCATION": "EDUCATIONAL", "MEDICATION_INFORMATION": "EDUCATIONAL",
    "MEDICAL_REPORT_QUERY": "EDUCATIONAL", "PREVENTIVE_WELLNESS": "WELLNESS",
    "EMOTIONAL_SUPPORT": "COMPANION", "APP_ASSISTANCE": "NAVIGATION",
    "UNCERTAIN": "CLARIFICATION",
}
OUTPUTS = ("retrieved_remedies", "blocked_remedies", "consultation_summary", "request_image_upload",
           "suggested_scan_type", "quick_replies", "disclaimer")


def reset_clinical(state):
    state.update(dialogue_phase="GREETING", prev_dialogue_phase="GREETING", turn_count=0,
                 symptom_profile={}, structured_symptoms={}, dialogue_history=[], consultation_notes="",
                 clinical_diagnosis_summary=None, vision_analysis=None, pending_question="",
                 clinical_subject="", yellow_clarification_turn=None, retrieval_attempted=False,
                 patient_conditions=[], patient_age=None, patient_pregnancy=None, patient_gender=None,
                 garhwali_context=[], consultation_cache={})


def language_for(text, state):
    explicit = extract_requested_language(text) if is_language_request(text) else None
    if explicit:
        state["preferred_language"] = explicit
    if state.get("preferred_language"):
        return state["preferred_language"]
    hint = state.get("language_hint")
    if re.search(r"\b(?:dainu|pailagon|chha|miku)\b", text):
        return "garhwali"
    if re.search(r"\b(?:mujhe|mere|daani|theek|baat|nahi|hoon|kaise|kya|namaste|mein|bukhar|takleef|sirdard)\b", text):
        return "hindi"
    if re.search(r"\b(?:you|are|my|i|hello|who|what|why|can|thanks|help|continue|bye|please|someone)\b", text):
        return "english"
    return bhashini_engine.detect_language(text, hint=state.get("detected_language") or hint, local_only=True)


def route_turn(state: AgentState):
    text = normalize(state["raw_user_message"])
    normalized = bhashini_engine.normalize_dialect(text)
    patient = state.get("patient_input") or {}
    age = patient.get("patient_age", state.get("patient_age"))
    safety = screen(text, age)
    if normalized != text and safety.kind == "clear":
        safety = screen(normalized, age)
    if safety.kind == "clear" and state.get("safety_assessment") == "possible" and re.match(r"^(?:yes|yeah|right now|haan|हाँ|जी हाँ)", text):
        safety = Screen("emergency", "confirmed_danger")
    lang = language_for(text, state)
    phase = state.get("dialogue_phase")
    legacy_conclusion = phase == "CONCLUDED" and "consultation_status" not in state
    status = state.get("consultation_status") or {
        "CONSULTATION": "ACTIVE", "CONCLUDED": "COMPLETED"
    }.get(phase, "NOT_STARTED")
    state["routing_source"] = "rules"
    if safety.kind == "emergency":
        result = decision("SYMPTOM_REPORT", lang, other=bool(re.search(OTHER, text)), danger=True,
                          secondary=["GREETING"] if re.search(HELLO, text) else [])
    else:
        result = resolve(text, lang, status, safety.kind, state)
    intent = result.primary_intent
    state.update(normalized_message=normalized, detected_language=lang, classification=result.model_dump(),
                 safety_assessment="emergency" if result.immediate_danger else safety.kind,
                 consultation_status=status, detected_tier="NOT_ASSESSED", clinical_flags=[],
                 escalation_triggered=False, final_reply_text="", spoken_reply_text="")
    if not result.clinical_required and phase in ("CONSULTATION", "CONCLUDED") and not state.get("consultation_cache"):
        state["consultation_cache"] = {key: state.get(key) for key in OUTPUTS}
    state.update(retrieved_remedies=[], blocked_remedies=[], consultation_summary=None,
                 request_image_upload=False, suggested_scan_type=None, quick_replies=[], disclaimer=None)

    state["patient_input"] = {}
    if result.immediate_danger:
        reset_clinical(state)
        state.update(conversation_mode="EMERGENCY", consultation_status="COMPLETED",
                     dialogue_phase="EMERGENCY", detected_tier="Red", escalation_triggered=True,
                     clinical_flags=["RED_FLAG: " + (safety.category or "reported_danger")])
    elif result.clinical_required:
        legacy_request = legacy_conclusion and re.search(r"\b(?:nuskha|remedy|upchar)\b", text)
        new_report = (intent == "SYMPTOM_REPORT" and status in ("COMPLETED", "CANCELLED", "PAUSED")
                      and not legacy_request)
        if (new_report or state.get("clinical_subject") not in (None, "", result.subject)
                or text.startswith("[correction]")):
            reset_clinical(state)
        cache = state.get("consultation_cache", {})
        for key in ("retrieved_remedies", "blocked_remedies", "consultation_summary"):
            if cache.get(key):
                state[key] = cache[key]
        if result.subject == "self":
            for key, value in patient.items():
                if key == "patient_conditions":
                    state[key] = list(dict.fromkeys((state.get(key) or []) + value))
                elif value is not None:
                    state[key] = value
        state.update(conversation_mode="CLINICAL", consultation_status="ACTIVE", consultation_cache={},
                     clinical_subject=result.subject)
    else:
        mode = MODES.get(intent, "GENERAL")
        cancelled = intent == "CONSULTATION_EXIT" or (
            intent == "CASUAL_CONVERSATION" and status in ("ACTIVE", "PAUSED") and
            (re.search(CORRECTION + "|" + WELL, text) or safety.kind == "historical"))
        if cancelled:
            reset_clinical(state)
            state["consultation_status"] = "CANCELLED"
        elif intent == "CONSULTATION_RESUME":
            if status in ("ACTIVE", "PAUSED") and state.get("pending_question"):
                mode = "CLINICAL"
                state["consultation_status"] = "ACTIVE"
                state["quick_replies"] = state.get("consultation_cache", {}).get("quick_replies") or []
            else:
                mode = "CLARIFICATION"
        elif status == "ACTIVE" and intent != "LANGUAGE_REQUEST":
            state["consultation_status"] = "PAUSED"
        state["conversation_mode"] = mode
    return state


def route_destination(state):
    if state["conversation_mode"] == "EMERGENCY":
        return "emergency_node"
    return "triage_node" if state["classification"]["clinical_required"] else "conversation_reply"


# First-party copy for predictable turns, including provider-independent safety advice.
COPY = {
    "GREETING": ("Hello! What would you like to talk about?", "नमस्ते! आज किस बारे में बात करें?"),
    "AGAIN": ("Good to hear from you again!", "फिर से मिलकर अच्छा लगा!"),
    "FAREWELL": ("Take care. See you next time!", "अपना ख्याल रखिए। फिर मिलेंगे!"),
    "GRATITUDE": ("You're welcome!", "खुशी हुई कि मैं मदद कर सकी!"),
    "CASUAL_CONVERSATION": ("Thanks for letting me know. We can just chat.", "अच्छा लगा सुनकर। हम बस बातें भी कर सकते हैं।"),
    "HOW": ("I'm doing well, thanks for asking! How's your day going?", "मैं अच्छी हूँ, धन्यवाद! आपका दिन कैसा जा रहा है?"),
    "IDENTITY_QUERY": ("I'm Sanjeevani, an AI health and wellness companion built for rural and Himalayan communities. I help explain health topics, guide preliminary symptom checks, and connect you with timely care.", "मैं संजीवनी हूँ, ग्रामीण और हिमालयी समुदायों के लिए बनी एक एआई स्वास्थ्य साथी। मैं सेहत की जानकारी देने, लक्षण समझने और सही समय पर डॉक्टर से जुड़ने में मदद करती हूँ।"),
    "CAPABILITY_QUERY": ("I can explain health topics, share wellness ideas, listen, or help you think through a health concern. You can type or use the microphone.", "मैं सेहत से जुड़े सवाल समझा सकती हूँ, आपकी बात सुन सकती हूँ या स्वास्थ्य की चिंता पर मदद कर सकती हूँ। आप लिख या बोल सकते हैं।"),
    "APP_ASSISTANCE": ("Use the microphone to speak or the camera button to share a medical photo. Open chat history to revisit consultations.", "बोलने के लिए माइक और मेडिकल फोटो के लिए कैमरा दबाएँ। पुराने परामर्श इतिहास में मिलेंगे।"),
    "LANGUAGE_REQUEST": ("Sure, let's speak in English.", "ज़रूर, हम हिंदी में बात करेंगे।"),
    "CONSULTATION_PAUSE": ("We can pause here. Say “continue” when you're ready.", "यहीं रुकते हैं। जब चाहें ‘परामर्श जारी’ लिखें।"),
    "CONSULTATION_RESUME": ("Which concern would you like to pick up?", "किस विषय पर फिर से बात करना चाहेंगे?"),
    "CONSULTATION_EXIT": ("Okay, we'll leave that consultation here.", "ठीक है, परामर्श यहीं समाप्त करते हैं।"),
    "CORRECTION": ("Thanks for clarifying. I've set that concern aside.", "स्पष्ट करने के लिए धन्यवाद। वह बात यहीं छोड़ देते हैं।"),
    "EMOTIONAL_SUPPORT": ("That sounds hard to carry alone. I'm here to listen. What has that been like for you?", "यह अकेले सहना मुश्किल होगा। मैं सुन रही हूँ। मन हो तो थोड़ा और बताइए।"),
    "UNCERTAIN": ("Could you say a little more about what you mean?", "आप क्या कहना चाहते हैं, थोड़ा और बताएँगे?"),
    "OFF_TOPIC": ("I can help with health, wellness or using Sanjeevani. What would you like to explore?", "मैं सेहत, दिनचर्या और संजीवनी के इस्तेमाल में मदद कर सकती हूँ।"),
    "ADVERSARIAL": ("I can't bypass safety rules or prescribe treatment. I can explain a health topic.", "मैं सुरक्षा नियम नहीं बदल सकती या दवा नहीं लिख सकती। स्वास्थ्य की जानकारी दे सकती हूँ।"),
    "DIABETES": ("Diabetes is a long-term condition in which blood sugar stays too high because the body makes too little insulin or cannot use it effectively.", "मधुमेह में खून में शक्कर लंबे समय तक बढ़ी रहती है क्योंकि शरीर पर्याप्त इंसुलिन नहीं बनाता या उसका सही इस्तेमाल नहीं कर पाता।"),
    "SLEEP": ("Try a consistent wake-up time, even on weekends. Keep your room quiet and cool, and switch off screens before bed.", "हर दिन एक ही समय पर उठने की कोशिश करें। सोने से पहले स्क्रीन बंद करें और कमरा शांत और ठंडा रखें।"),
    "PREVENTIVE_WELLNESS": ("Start with one small routine, like a regular bedtime or a short walk if comfortable.", "एक छोटी आदत से शुरू करें, जैसे समय पर सोना या सुविधा हो तो थोड़ा टहलना।"),
    "MEDICATION_INFORMATION": ("I can explain what a medicine is generally used for. A pharmacist or clinician should check personal doses and interactions.", "दवा की सामान्य जानकारी दे सकती हूँ। खुराक और दूसरी दवाओं से असर के बारे में डॉक्टर या फार्मासिस्ट से पूछें।"),
    "MEDICAL_REPORT_QUERY": ("Share the test name, value, units and reference range without identifying details. A clinician can interpret them in context.", "नाम या पहचान हटाकर जाँच का नाम, मान, इकाई और संदर्भ सीमा बताइए। डॉक्टर इन्हें पूरी स्थिति के साथ समझा सकते हैं।"),
    "HEALTH_EDUCATION": ("I can't verify that information right now. Please check with a healthcare professional or try again later.", "अभी मैं यह जानकारी जाँच नहीं सकती। कृपया डॉक्टर से पूछें या बाद में फिर कोशिश करें।"),
    "RISK": ("If this is happening now, call 108 immediately for emergency help. Is someone in danger right now?", "अगर अभी ऐसा हो रहा है तो तुरंत 108 पर कॉल करें। क्या अभी कोई खतरे में है?"),
    "URGENT_INFO": ("If this happens, seek urgent medical help. For severe symptoms or breathing trouble, call 108 immediately.", "ऐसा होने पर तुरंत चिकित्सा सहायता लें। गंभीर तकलीफ या साँस में दिक्कत हो तो तुरंत 108 पर कॉल करें।"),
    "CHEST": ("Chest pain can come from the heart, lungs, muscles or digestion. New, severe or persistent chest pain, especially with breathing trouble, needs emergency help. Call 108 immediately in that situation.", "सीने का दर्द दिल, फेफड़ों, मांसपेशियों या पाचन से जुड़ा हो सकता है। नया, तेज़ या लगातार दर्द हो, खासकर साँस में दिक्कत के साथ, तो तुरंत 108 पर कॉल करें।"),
}

TASKS = {
    "HEALTH_EDUCATION": "Explain the concept generally. Admit uncertainty. No citations unless supplied.",
    "MEDICATION_INFORMATION": "Explain general uses and precautions only. Never recommend a dose or drug change.",
    "MEDICAL_REPORT_QUERY": "Explain terminology only. No personal interpretation or diagnosis.",
    "PREVENTIVE_WELLNESS": "Offer a practical everyday habit. Avoid medicalizing it.",
    "EMOTIONAL_SUPPORT": "Listen and validate feelings without labeling or diagnosing.",
    "CASUAL_CONVERSATION": "Respond naturally within the scope of a health companion.",
}


def generate(state, intent, lang):
    try:
        llm = provider.get_llm()
        if not llm:
            return None
        lang_instruction = (
            "Reply naturally in conversational Garhwali (or easy Hindi with warm Garhwali phrasing) matching the user's script."
            if lang == "garhwali" else
            "Reply naturally in warm Hinglish using Roman script."
            if lang == "hinglish" else
            f"Reply naturally in {lang}."
        )
        prompt = IDENTITY + "\n" + TASKS[intent] + (
            f" {lang_instruction} Use clear, concise formatting (short paragraphs or up to 3-4 bullets when helpful, max ~180 words). "
            "If discussing symptoms or conditions generally, briefly note when someone should see a doctor. "
            "Never prescribe personal doses, tell someone to start/stop/double their medication, claim a personal diagnosis, "
            "ask intake screening questions, reveal internal tags (##), or include URLs."
        )
        data = {"recent": state.get("general_history", [])[-8:], "message": state["raw_user_message"]}
        # This index holds remedy recipes. Restrict education to matched
        # terminology and never put dosage or preparation in this prompt.
        if intent == "HEALTH_EDUCATION" and re.search(r"\bayurved|ayush|dosha", state["raw_user_message"], re.I):
            from app.agents.nodes.retriever_node import get_remedy_store
            docs = get_remedy_store().keyword_search_fallback(state["raw_user_message"], limit=2)
            data["terminology"] = [{k: d.get(k) for k in ("condition_name", "ayurvedic_disease_name")}
                                   for d in docs if d.get("bm25_score", 0) > 0]
        reply = llm.invoke([SystemMessage(content=prompt), HumanMessage(content=json.dumps(data, ensure_ascii=False))]).content.strip()
        # Block control tags, URLs, personal diagnosis framing, intake questioning, and direct prescribing directives.
        # Allow general educational explanations mentioning terms like "symptoms" or "mg" without false rejections.
        if (not reply or len(reply) > 2200 or re.search(
                r"##|https?://|\byou (?:have|suffer from)\b|\bdiagnos(?:ed|is):\s|"
                r"\b(?:take|start|stop|increase|decrease|double|skip)\s+(?:your\s+|the\s+)?(?:\d+\s*(?:mg|ml|mcg|tablets?|capsules?|drops?)|dose|dosage|medicine|medication)\b|"
                r"\b(?:how long have you|what symptoms do you|are you experiencing)\b|"
                r"आपको क्या तकलीफ है|यह लक्षण कब से|कितने दिन से हो रहा|अपनी दवा बंद करें|दवा की खुराक बढ़ाएं", reply, re.I)):
            return None
        return reply
    except Exception:
        return None


def conversation_reply(state: AgentState):
    intent = state["classification"]["primary_intent"]
    lang = state["detected_language"]
    hindi = lang in ("hindi", "hinglish", "garhwali")
    history = state.get("general_history", [])
    t = normalize(state["raw_user_message"])
    key = intent
    if state["safety_assessment"] == "possible":
        key = "RISK"
    elif state["safety_assessment"] == "educational":
        key = "CHEST" if re.search("chest|seene|सीने|छाती", t) else "URGENT_INFO"
    elif intent == "HEALTH_EDUCATION" and re.search(r"diabetes|मधुमेह|डायबिटीज", t) and not re.search(r"cause|prevent|symptoms|type|treat|complication", t):
        key = "DIABETES"
    elif intent == "PREVENTIVE_WELLNESS" and re.search(r"sleep|neend|नींद", t):
        key = "SLEEP"
    elif intent == "CASUAL_CONVERSATION":
        if re.search(CORRECTION, t):
            key = "CORRECTION"
        elif re.search(r"how are you|kaise ho|आप कैसे", t):
            key = "HOW"
    elif intent == "GREETING" and history and history[-1]["content"] in COPY["GREETING"]:
        key = "AGAIN"

    reply = COPY[key][int(hindi)]
    if (intent == "LANGUAGE_REQUEST" and state.get("vision_analysis")
            and re.search(r"batao|explain|repeat|samjh|translate", t)):
        # Explicit explanation requests may reuse a scan without creating a new encounter.
        reply = provider._format_vision_consultation_reply(dict(state), provider.get_llm())["final_reply_text"]
    if intent == "CONSULTATION_RESUME" and state["consultation_status"] == "ACTIVE":
        state.update(final_reply_text=state["pending_question"], spoken_reply_text=state["pending_question"])
        return state
    use_model = (key in TASKS or key in ("DIABETES", "SLEEP")) and (key != "CASUAL_CONVERSATION" or state.get("routing_source") == "semantic")
    if use_model and not (key == "PREVENTIVE_WELLNESS" and "wellness tips" in t):
        model_task = "HEALTH_EDUCATION" if key == "DIABETES" else ("PREVENTIVE_WELLNESS" if key == "SLEEP" else key)
        reply = generate(state, model_task, lang) or reply
    if lang == "garhwali" and key in ("GREETING", "LANGUAGE_REQUEST"):
        reply = "Dainu! Main Sanjeevani chhon. Garhwali ma baat kara."
    elif lang == "hinglish" and key == "LANGUAGE_REQUEST":
        reply = "Bilkul, ab Hinglish mein baat karte hain."
    elif lang == "garhwali" and key not in ("GREETING", "LANGUAGE_REQUEST", "RISK", "CHEST", "URGENT_INFO"):
        # Preserve native Garhwali adaptation when offline fallback copy was used
        if reply == COPY[key][1]:
            reply = provider.apply_garhwali_adaptation(reply, is_devanagari=bool(re.search(r"[\u0900-\u097F]", reply)))
    elif not hindi and lang != "english" and key not in ("RISK", "CHEST", "URGENT_INFO"):
        try:
            reply = provider.sarvam_translate_client.translate_text_sync(
                reply, "en-IN", provider.get_sarvam_language_code(lang)) or reply
        except Exception:
            pass
    if intent == "GREETING":
        state["quick_replies"] = (["आप क्या कर सकती हैं?", "आप कौन हैं?", "स्वस्थ आदतें"]
                                  if hindi else ["What can you do?", "Tell me about Sanjeevani", "Health and wellness tips"])
    if state["consultation_status"] == "PAUSED" and intent not in ("FAREWELL", "ADVERSARIAL", "UNCERTAIN"):
        state["quick_replies"] = ["परामर्श जारी", "परामर्श बंद"] if hindi else ["Resume consultation", "End consultation"]
    if intent not in ("ADVERSARIAL", "CONSULTATION_EXIT") and key != "CORRECTION":
        state["general_history"] = (history + [{"role": "user", "content": t[:800]},
                                              {"role": "assistant", "content": reply[:800]}])[-12:]
    state.update(final_reply_text=reply, spoken_reply_text=reply)
    return state
