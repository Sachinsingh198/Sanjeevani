from app.agents.state import AgentState

def emergency_node(state: AgentState) -> AgentState:
    state.update(retrieved_remedies=[], blocked_remedies=[], quick_replies=[], consultation_summary=None,
                 conversation_mode="EMERGENCY", consultation_status="COMPLETED", dialogue_phase="EMERGENCY",
                 safety_assessment="emergency", escalation_triggered=True, detected_tier="Red",
                 pending_question="", request_image_upload=False)
    lang = state.get("detected_language", "hindi")

    if lang == "garhwali":
        body = (
            "आपातकालीन चेतावनी (EMERGENCY)! गम्भीर लक्ष्ण छन। "
            "घरेलू नुस्खा नी आज़मावा। तुरंत 108 एम्बुलेंस बुलाओ या अस्पताल जावा।"
        )
        disclaimer = "⚕️ यै सिर्फ प्रारम्भिक आपातकालीन चेतावनी छ। गम्भीर तकलीफ मा तुरंत 108 एम्बुलेंस या अस्पताल बटि सम्पर्क करा।"
    elif lang in ("hindi", "hi", "hinglish"):
        body = (
            "आपातकालीन चेतावनी (EMERGENCY): गंभीर और जानलेवा लक्षण पाए गए हैं। "
            "घरेलू नुस्खों पर निर्भर न रहें। मरीज को आरामदायक स्थिति में रखें, "
            "और तुरंत 108 एम्बुलेंस को कॉल करें या निकटतम अस्पताल ले जाएं।"
        )
        disclaimer = "⚕️ यह आपातकालीन सुरक्षा सूचना है, विस्तृत चिकित्सकीय विकल्प नहीं। कृपया तुरंत 108 एम्बुलेंस या निकटतम अस्पताल से संपर्क करें।"
    else:
        body = (
            "EMERGENCY WARNING: Critical and potentially life-threatening symptoms identified. "
            "Do not rely on home remedies. Keep the patient comfortable and immediately call "
            "108 for emergency medical assistance or proceed to the nearest hospital."
        )
        disclaimer = "⚕️ This is an emergency safety alert, not a complete medical substitute. Seek urgent professional care immediately."
    if any("crisis" in flag for flag in state.get("clinical_flags", [])):
        body = ("EMERGENCY — अभी 108 पर कॉल करें। किसी भरोसेमंद व्यक्ति को पास बुलाएँ। आपको यह अकेले नहीं सहना है।"
                if lang in ("hindi", "garhwali", "hinglish") else
                "EMERGENCY — Please call 108 now. Ask someone you trust to stay close and help keep everyone safe. You don't have to face this alone.")

    state["disclaimer"] = disclaimer
    state["final_reply_text"] = state["spoken_reply_text"] = f"{body}\n\n{disclaimer}"
    return state
