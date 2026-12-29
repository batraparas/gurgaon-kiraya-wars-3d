import asyncio
import json
from pathlib import Path
import edge_tts

OUT_DIR = Path(r"c:\Users\paras\Downloads\Projects\games\gurgaon-3d\audio")

VOICE_PROFILES = {
    "uncle":         ("hi-IN-MadhurNeural", "-18Hz", "-6%"),
    "aunty":         ("hi-IN-SwaraNeural",  "-6Hz",  "-4%"),
    "male":          ("hi-IN-MadhurNeural", "+2Hz",  "+4%"),
    "female":        ("hi-IN-SwaraNeural",  "+12Hz", "+4%"),
    "player_tenant": ("hi-IN-MadhurNeural", "+10Hz", "+8%"),
}

ITEMS = [
    ("ped_0", "male",   "दो साल से सिक्योरिटी फंसी है भाई, ईएमआई पे चाय पी रहा हूँ!"),
    ("ped_1", "female", "ज़ूम कॉल पे बोलती हूँ घर बड़ा है — एक्चुअली वन आर के है!"),
    ("ped_2", "male",   "यू ब्लॉक में दस मिनट डिलीवरी? पहले गाय से रास्ता माँगो!"),
    ("ped_3", "female", "पानी छह बजे आता है, अलार्म मिस मतलब ड्राई क्लीन लाइफ!"),
    ("ped_4", "uncle",  "शर्मा जी के तीन सिम कार्ड हैं — एक तो कनाडा वाला ओनर है!"),
    ("ped_5", "female", "वी आर अ फैमिली बोलके सैटर्डे शिफ्ट डाल दी भाई!"),
    ("ped_6", "male",   "पार्किंग नहीं है, पर हॉर्न फुल वॉल्यूम बजाना ज़रूरी है!"),
    ("ped_7", "male",   "डीएलएफ बिल्डिंग दस से यू ब्लॉक आया हूँ बस गुप्ता जी की चाय पीने!"),
    ("ped_8", "female", "ब्रोकरेज फ्री ऐप बनाई थी, शर्मा जी ने डोमेन खरीद लिया!"),
    ("ped_9", "male",   "शिफ्ट खत्म, रैपिड मेट्रो मिस, अब पैदल ही जाऊँ!"),
    ("ped_10","aunty",  "बैचलर लोग रात को मैगी बनाते हैं, सोसाइटी खराब हो रही है!"),
    ("ped_11","male",   "आजकल यू ब्लॉक में लफड़ा और वीडियो रील दोनों फ्री मिलते हैं!"),
    ("ped_p_agree", "player_tenant", "हाँ भाई, गुड़गाँव में यही चल रहा है!"),
    ("ped_r_agree", "male",          "बिल्कुल! चाय पे मिलते हैं कभी!"),
    ("ped_p_tip",   "player_tenant", "यहाँ कोई सीक्रेट टिप है क्या?"),
    ("ped_r_tip",   "male",          "यू ब्लॉक के चौथे फ्लोर पे मत जाना बिना वीडियो बनाए!"),
]

async def gen(sem, cid, vkey, text):
    out = OUT_DIR / f"{cid}.mp3"
    voice, pitch, rate = VOICE_PROFILES[vkey]
    async with sem:
        for attempt in range(3):
            try:
                await edge_tts.Communicate(text=text, voice=voice, pitch=pitch, rate=rate).save(str(out))
                return cid, True
            except Exception:
                if attempt == 2:
                    return cid, False
                await asyncio.sleep(0.9 * (attempt + 1))

async def main():
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    sem = asyncio.Semaphore(2)
    res = await asyncio.gather(*(gen(sem, *it) for it in ITEMS))
    ok = sum(1 for _, s in res if s)
    print(f"Street NPC clips ready: {ok}/{len(ITEMS)}")
    if ok != len(ITEMS):
        raise SystemExit(1)

if __name__ == "__main__":
    asyncio.run(main())
