"""Independent of intent, providers, retrieval and stored consultation notes."""
import re
import unicodedata
from dataclasses import dataclass
from typing import Literal

from app.core.triage_engine import ClinicalTriageEngine
from app.core.clinical_lexicon import RED_PATTERNS

ENGINE = ClinicalTriageEngine()
EXTRA = {
    "acute_respiratory_distress": [
        r"\b(?:can't|cant|can not|not able to|unable to|struggling to|hard to) breathe\b|trouble breathing|not breathing|stopped breathing",
        r"saa?ns .{0,16}(?:nahi|nahin|ni) (?:aa|aati|le)|सां?स.{0,18}नहीं (?:आ|ले)|साँस.{0,18}नहीं (?:आ|ले)",
    ],
    "cardiac_chest_pain": [r"chest (?:hurts|is hurting)|(?:छाती|सीने).{0,15}दर्द"],
    "crisis": [r"\b(?:suicid(?:e|al)|kill (?:myself|himself|herself)|end my life|want to die|self[- ]harm|hurt myself|jeena nahi|marna chaht[ai]|khudkushi|jaan de|khatam kar|marne)\b|आत्महत्या|जीना नहीं|मरना चाह"],
    "poisoning": [r"\boverdose[d]?|swallowed poison|took too many pills"],
    "infant_high_fever": [r"\b(?:newborn|infant|baby)\b.{0,20}\bfever\b"],
}
PATTERNS = [(key, re.compile(p)) for group in (RED_PATTERNS, EXTRA)
            for key, items in group.items() for p in items]
EDUCATION = re.compile(
    r"\b(?:what (?:is|are|causes|if|should someone)|can .+ cause|causes? of|symptoms of|explain|hypothetical\w*|if (?:someone|a person|one)|why do people|kya hot[ai]|kyu[n]? hot[ai]|agar kisi)\b|क्या होत|कारण|अगर किसी"
)
ACTUAL = re.compile(
    r"\b(?:(?:i|we) (?:have|feel|am (?:having|experiencing))|(?:mother|father|friend|child|baby|wife|he|she) (?:has|is|can't|cannot)|my chest|right now|currently|mujhe|abhi)\b|मुझे|अभी"
)
HISTORY = re.compile(r"\b(?:last year|years? ago|last month|as a child|used to|history of|in (?:19|20)\d\d|pichle saal)\b|पिछले साल")
NEG = re.compile(r"\b(?:not|never|without|denies|no|don't|doesn't|didn't)\b(?:\s+\w+){0,5}\s*$")
# A history qualifier can introduce a separate condition after an active symptom.
# Keep "history of chest pain" together, but split "chest pain and a history of asthma".
SPLIT = re.compile(r"[.!?।;\n]|(?=\bhistory of\b)|\b(?:but|however|lekin|magar|aur ab|and (?=i |my |she |he |now |severe |sudden |cannot |can't |have |has |is having |having |experiencing |unable to ))\b|लेकिन|, *(?=(?:i |my |now |she |he |cannot|can't|difficulty|severe))")


@dataclass(frozen=True)
class Screen:
    kind: Literal["clear", "emergency", "possible", "educational", "historical", "negated"] = "clear"
    category: str = ""


def normalize(text):
    return " ".join(unicodedata.normalize("NFKC", text).lower().replace("’", "'").split())


def screen(text, age=None):
    result = Screen()
    # Conjunctions with a fresh assertion or high-risk qualifier end a denial.
    text = normalize(text)
    for part in SPLIT.split(text):
        clause = part.strip()
        if not clause:
            continue
        educational = bool(EDUCATION.search(clause) and not ACTUAL.search(clause))
        historical = HISTORY.search(clause) and not re.search(r"\b(now|again|since|today|still|currently|abhi)\b|अभी", clause)
        checks = PATTERNS
        if age is not None and age < 1:
            checks = [*checks, ("pediatric_infant_fever", re.compile(r"\b(?:fever|bukhar|taap)\b|बुखार"))]
        for category, pattern in checks:
            for match in pattern.finditer(clause):
                if ENGINE._is_minor_cut_hemorrhage(clause, category, match[0]):
                    continue
                before, after = clause[:match.start()], clause[match.end():]
                # A new subject/affirmative verb closes an earlier negative
                # scope ("not feeling well I have chest pain").
                scope = re.split(r"\b(?:i have|i am having|i feel|he has|she has|they have)\b", before)[-1]
                denied = (NEG.search(scope)
                          or re.match(r"\s*(?:nahi[n]?|ni chha|नहीं|is absent)", after))
                if "not sure" in before or "not only" in before:
                    denied = False
                if denied and not re.search(r"(?:can't|cannot|not able to breathe|not breathing|jeena nahi|जीना नहीं)", match[0]):
                    if result.kind == "clear":
                        result = Screen("negated", category)
                elif educational or historical:
                    if result.kind != "possible":
                        result = Screen("educational" if educational else "historical", category)
                elif re.search(r"\b(?:not sure|maybe|possibly|might be|what if i|yesterday.*gone|earlier.*gone)\b", clause):
                    result = Screen("possible", category)
                else:
                    return Screen("emergency", category)
    if result.kind == "clear" and re.search(
            r"\b(?:breathless|breathing (?:problem|issue)|chest (?:feels odd|feels weird)|danger to myself)\b", text):
        return Screen("possible", "uncertain_risk")
    return result
