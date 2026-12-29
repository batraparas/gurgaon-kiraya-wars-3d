"""Generate natural Indian Hindi/Hinglish neural MP3 voice clips using edge-tts."""
import asyncio
import json
from pathlib import Path
import edge_tts

ROOT = Path(__file__).resolve().parent.parent
MANIFEST = ROOT / "audio" / "manifest_src.json"
OUT_DIR = ROOT / "audio"

VOICE_PROFILES = {
    "uncle":         ("hi-IN-MadhurNeural", "-18Hz", "-6%"),
    "aunty":         ("hi-IN-SwaraNeural",  "-6Hz",  "-4%"),
    "male":          ("hi-IN-MadhurNeural", "+2Hz",  "+4%"),
    "female":        ("hi-IN-SwaraNeural",  "+12Hz", "+4%"),
    "child":         ("hi-IN-SwaraNeural",  "+34Hz", "+16%"),
    "player_tenant": ("hi-IN-MadhurNeural", "+10Hz", "+8%"),
    "player_dealer": ("hi-IN-MadhurNeural", "-18Hz", "-4%"),
}

async def gen_one(sem, item):
    cid = item["id"]
    out_path = OUT_DIR / f"{cid}.mp3"
    if out_path.exists() and out_path.stat().st_size > 1000:
        return cid, True, "cached"

    voice_key = item.get("voice", "male")
    voice, pitch, rate = VOICE_PROFILES.get(voice_key, VOICE_PROFILES["male"])
    text = item["text_hi"].strip()

    async with sem:
        for attempt in range(3):
            try:
                comm = edge_tts.Communicate(text=text, voice=voice, pitch=pitch, rate=rate)
                await comm.save(str(out_path))
                return cid, True, "ok"
            except Exception as exc:
                if attempt == 2:
                    return cid, False, str(exc)
                await asyncio.sleep(0.8 * (attempt + 1))

async def main():
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    items = json.loads(MANIFEST.read_text(encoding="utf-8"))
    print(f"Generating {len(items)} Hindi/Hinglish neural MP3 clips...")
    sem = asyncio.Semaphore(2)
    results = await asyncio.gather(*(gen_one(sem, it) for it in items))
    ok = sum(1 for _, s, _ in results if s)
    bad = [(cid, msg) for cid, s, msg in results if not s]
    print(f"Done: {ok}/{len(items)} ready")
    if bad:
        print("Failed:", bad[:5])
        raise SystemExit(1)

if __name__ == "__main__":
    asyncio.run(main())
