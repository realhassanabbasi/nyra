"""Shared English and Roman Urdu cues. export_guest.py copies data into the offline build."""

import re

# Expressions use the JS and Python common subset. Capture just the sensitive part.
PATTERNS = [
    (
        "Secret",
        r"""\b(?:password|passcode|api[_ -]?key|access[_ -]?token|bearer|secret|pin)(?:\s+is\b)?(?:\s*[:=]\s*|\s+)("[^"\n]+"|'[^'\n]+'|[^\s,;]+)""",
    ),
    ("Secret", r"\b(?:sk-|ghp_|github_pat_)[a-z0-9_\-]{9,}"),
    ("Email", r"[\w.+-]+@[\w.-]+\.[a-z]{2,}"),
    ("CNIC", r"(?<!\d)\d{5}-?\d{7}-?\d(?!\d)"),
    (
        "Account",
        r"\bPK\d{2}[A-Z]{4}\d{16}\b|\b(?:account|iban|acct)\s*(?:number|no\.?)?\s*(?:is\s+|[:#-]\s*)?([A-Z0-9-]{6,32})\b",
    ),
    ("Card", r"(?<!\d)(?:\d[ -]?){14,18}\d(?!\d)"),
    (
        "Phone",
        r"(?<!\d)(?:\+?92[ -]?|0)3\d{2}[ -]?\d{7}(?!\d)|(?<!\d)\+?\d[ .()-]?(?:\d[ .()-]?){8,10}\d(?!\d)",
    ),
    (
        "Address",
        r"\b(?:house|flat|street|plot|address|ghar)\s*(?:no\.?)?\s*(?:is|[:#])?\s*\d[^\n.;]{0,95}?(?=\s+(?:and|my|aur|please|hai|send|email|call|for|to)\b|[\n.;]|$)",
    ),
    (
        "Student ID",
        r"\b(?:roll(?: number| no\.?)?|student id|registration id|reg no\.?)\s*(?:is\s+|[:#-]\s*)?([\w-]*\d[\w-]*)",
    ),
    (
        "Date of birth",
        r"\b(?:dob|date of birth|born on|birthday)\s*(?:is|[:=-])?\s*(\d{1,4}[/.-]\d{1,2}[/.-]\d{1,4}|\d{1,2} +[a-z]{3,9} +\d{4}|[a-z]{3,9} +\d{1,2},? +\d{4})\b",
    ),
    (
        "Location",
        r"\b(?:Lahore|Islamabad|Peshawar|Karachi|Rawalpindi|Quetta|Multan|Faisalabad|Sialkot|Abbottabad|Hyderabad|Gujranwala|Gujrat|Bahawalpur|Sargodha|Murree|Muzaffarabad|Swat|Sukkur|London|New York|Dubai|Pakistan)\b",
    ),
    (
        "Name",
        r"\b(?:Amina Khan|Hira Shah|Ali Raza|John Doe|Sara Malik|Hassan Abbasi|Ahmed Khan|Jane Doe|John Smith)\b",
    ),
]
EXTRA = {
    "Student": ("Student ID", r"\b\d{6,8}\b"),
    "Engineer": ("Host", r"\b(?:\d{1,3}\.){3}\d{1,3}\b"),
}
EXTRA["Teacher"] = EXTRA["Student"]
CUES = {
    "Name": r"\b(?:(?:(?:full|first|last|user|real) +)?name(?: +is|['’]s)?|(?:mera|meri|uska|ka) +na+m(?: +hai)?|na+m(?: +hai)?|i +am|i['’]?m|this +is|call +me|my +(?:father|mother|sister|brother|wife|husband|friend|son|daughter)(?:['’]s +name)?(?: +is)?|mein|main|mai|myself|mr\.?|mrs\.?|ms\.?|dr\.?|dear|named)\b(?:[ \t]*[:=\-][ \t]*|[ \t]+)[\"'“]*",
    "Location": r"\b(?:i(?:['’]m| +am|m)? +(?:originally +)?from|(?:live|lives|living|stay|based|reside|located|born) +(?:at|in)|(?:my +)?(?:city|location|hometown|address|shehar|shahar)(?: +is| +hai)?)\b(?:[ \t]*[:=\-][ \t]*|[ \t]+)",
    "Organization": r"\b(?:work(?:ing)? +(?:at|for)|study(?:ing)? +at|(?:my +)?(?:company|employer|organization|school|university)(?: +is)?)\b(?:[ \t]*[:=\-][ \t]*|[ \t]+)",
}
STOP = """a an the my me or your our his her in and of is are this that to from i im i'm i’m live lives living based with at as by on who how what why about near for into age aged years old please can could will want need like love looking trying using doing working studying going feeling learning ready happy sorry here interested writing applying building making creating developing reading testing preparing travelling traveling planning busy available afraid unable having designing facing confused stuck excited glad grateful fine good great student teacher engineer developer named currently also just really very now today originally recently actually not but where when welcome regards greetings assistant data report news notes information file output input response question tasks sample demo name email phone address location city password number dob born help write create make tell send call contact reply draft explain summarize translate find suggest give generate show plan prepare thank thanks next hi hello hey dear mr mrs ms dr aur ka ko ki ke hai ha hain ho hun hoon hu main mein mai se say sy mera meri rehta rehti rahta rahti karta karti mujhe ye yeh bhi par per ya naam nam karo likho batao ap aap""".split()
TOKEN = r"[A-Za-zÀ-ÖØ-öø-ÿĀ-ž]+(?:['’\-][A-Za-zÀ-ÖØ-öø-ÿĀ-ž]+)*"
TAIL = r"\s+(?:from|based in|living in|in)\s+"
ROMAN = r"\b([a-zA-Z]{3,}(?: +[a-zA-Z]{3,})?) +(?:se|sy|mein|main) +(?:hoon|hun|hu|rehta|rehti|rahta|rahti)\b"
# Short introductions without "my name is", including a comma followed by a known city.
SHORT = r"^[ \t]*([a-zÀ-ž][a-zÀ-ž'’-]{1,35}(?: +[a-zÀ-ž][a-zÀ-ž'’-]{1,35}){0,3})(?: +(?:from|lives? +in|based +in) +|, +)"
WEIGHTS = {
    "Name": 30,
    "Location": 15,
    "Secret": 80,
    "Account": 65,
    "CNIC": 65,
    "Card": 70,
    "Address": 40,
    "Date of birth": 30,
}
ALIASES = {
    "Name": [
        "Sara Malik",
        "Noor Aziz",
        "Hadi Shah",
        "Mina Ali",
        "Daniyal Shah",
        "Iqra Zain",
    ],
    "Location": ["Sialkot", "Hyderabad", "Gujrat", "Quetta"],
    "Organization": ["Example Labs", "Pine Studio", "Sample College"],
}


def context_hits(text):
    found = []

    def collect(start, kind):
        end = start
        for _ in range(5):
            word = re.match(TOKEN, text[start:])
            if not word or word[0].lower() in STOP:
                break
            end = start + len(word[0])
            space = re.match(r"[ \t]+", text[end:])
            if not space:
                break
            start = end + len(space[0])
        return end

    def capture(start, kind):
        end = collect(start, kind)
        if end > start:
            found.append((start, end, kind))
            tail = re.match(TAIL, text[end:], re.I)
            if kind == "Name" and tail:
                capture(end + len(tail[0]), "Location")

    short = re.match(SHORT, text, re.I)
    if short and not any(w.lower() in STOP for w in short[1].split()):
        comma = "," in short[0]
        if not comma or re.match(
            next(v for k, v in PATTERNS if k == "Location"), text[short.end() :], re.I
        ):
            found.append((*short.span(1), "Name"))
            capture(short.end(), "Location")
    for kind, cue in CUES.items():
        for m in re.finditer(cue, text, re.I):
            capture(m.end(), kind)
    for m in re.finditer(ROMAN, text, re.I):
        v = m[1].split()[-1]
        if v.lower() not in STOP:
            found.append((m.end(1) - len(v), m.end(1), "Location"))
    # In "main Lahore se hun", Lahore is the place, not the speaker.
    places = {(a, b) for a, b, k in found if k == "Location"}
    return [(a, b, k) for a, b, k in found if k != "Name" or (a, b) not in places]
