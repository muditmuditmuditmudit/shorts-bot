"""Shorts bot: `python bot.py analyze` then `python bot.py make`."""
import asyncio, datetime as dt, json, os, random, shutil, subprocess, sys
from pathlib import Path
from zoneinfo import ZoneInfo

import edge_tts
import requests
from google.oauth2.credentials import Credentials
from googleapiclient.discovery import build
from googleapiclient.http import MediaFileUpload

ROOT = Path(__file__).parent
CFG = json.loads((ROOT / "config.json").read_text())
HIST = ROOT / "data" / "history.json"
SCHEDULE = ROOT / "data" / "schedule.json"
WORK = ROOT / "work"


# ---------- helpers ----------
def load():
    return json.loads(HIST.read_text())


def save(h):
    HIST.write_text(json.dumps(h, indent=2))


def creds():
    return Credentials(
        None,
        refresh_token=os.environ["YT_REFRESH_TOKEN"],
        token_uri="https://oauth2.googleapis.com/token",
        client_id=os.environ["YT_CLIENT_ID"],
        client_secret=os.environ["YT_CLIENT_SECRET"],
    )


def run(*args):
    subprocess.run([str(a) for a in args], check=True)


def duration(path):
    out = subprocess.check_output(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration",
         "-of", "csv=p=0", str(path)])
    return float(out.strip())


# ---------- 1. plan (LLM + performance feedback) ----------
def perf_summary(h):
    # Compare videos at the same age; early performance is too noisy to rank.
    eligible = []
    for v in h:
        snapshots = v.get("snapshots", [])
        for target_age in (2, 7):
            match = next((x for x in reversed(snapshots)
                          if x.get("age_days") == target_age), None)
            if match is not None:
                eligible.append((target_age, v, match))

    if len(eligible) < 5:
        return (
            f"Only {len(eligible)} videos have comparable age-based snapshots. "
            "Not enough evidence to declare winners or losers. Test varied topics "
            "and hooks; do not overfit to early views."
        )

    sections = []
    for age in (2, 7):
        cohort = [(v, snap) for a, v, snap in eligible if a == age]
        if len(cohort) < 3:
            continue
        cohort.sort(key=lambda item: item[1].get("views", 0), reverse=True)

        def line(item):
            v, snap = item
            return (
                f'- "{v["title"]}" | topic: {v.get("topic", "unknown")} '
                f'| hook: {v.get("hook_style", "unknown")} '
                f'| views {snap.get("views", 0)} | likes {snap.get("likes", 0)} '
                f'| comments {snap.get("comments", 0)}'
            )

        sections.append(
            f"VIDEOS AT {age} DAYS OLD (same-age comparison):\\n"
            + "TOP:\\n" + "\\n".join(line(x) for x in cohort[:3])
            + "\\nBOTTOM:\\n" + "\\n".join(line(x) for x in cohort[-3:])
        )

    if not sections:
        return (
            "Snapshots exist, but there are not enough videos in the same age "
            "group to compare reliably. Keep experimenting; do not declare winners."
        )
    return "\\n\\n".join(sections)


def gemini(prompt):
    model = os.environ.get("GEMINI_MODEL", "gemini-3.5-flash-lite")
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
    payload = {
        "contents": [{"parts": [{"text": prompt}]}],
        "generationConfig": {"responseMimeType": "application/json", "temperature": 1.0},
    }
    retryable = (429, 500, 502, 503, 504)
    last_error = None
    for attempt in range(7):
        try:
            r = requests.post(
                url, params={"key": os.environ["GEMINI_API_KEY"]},
                json=payload, timeout=120)
        except requests.RequestException as exc:
            last_error = str(exc)
            r = None
        if r is not None and r.status_code not in retryable:
            r.raise_for_status()
            break
        if r is not None:
            last_error = f"HTTP {r.status_code}: {r.text[:1000]}"
            retry_after = r.headers.get("Retry-After")
        else:
            retry_after = None
        if attempt == 6:
            raise RuntimeError(
                f"Gemini unavailable after 7 attempts. Last error: {last_error}")
        wait = min(120, 10 * (2 ** attempt))
        try:
            if retry_after:
                wait = max(wait, min(180, int(retry_after)))
        except (TypeError, ValueError):
            pass
        print(f"Gemini unavailable ({last_error}); retrying in {wait}s...", flush=True)
        import time
        time.sleep(wait)
    return json.loads(r.json()["candidates"][0]["content"]["parts"][0]["text"])


def plan(h):
    used_hooks = [v.get("hook_style", "unknown") for v in h]
    used_topics = [v.get("topic", "") for v in h][-100:]
    prompt = f"""You are the writer and visual editor for a high-quality educational YouTube Shorts channel.
Niche: {CFG['niche']}. Audience: {CFG['audience']}.

PERFORMANCE LESSONS:
{perf_summary(h)}

Hook styles used so far: {used_hooks}
Available hook styles: {CFG['hook_styles']}
If fewer than 15 videos have comparable analytics, experiment with the least-used hook style.
Previously covered topics (avoid these and close paraphrases): {used_topics}

Create ONE surprising, accurate, self-contained fact Short.
EDITORIAL RULES:
- Choose a specific, verifiable fact with a clear payoff. Avoid vague trivia, myths, clickbait,
  conspiracy claims, medical advice, graphic events, and claims about living private people.
- Do not invent quotes, dates, numbers, studies, or causal explanations. If uncertain, choose another fact.
- Give 2-3 source URLs from reputable primary or established reference sources in "sources".
  Sources must directly support the central claim; never fabricate URLs. If you cannot provide
  credible sources, choose a different, well-established fact.
- Narration MUST contain 145-170 words total across all scenes (roughly 45-60 seconds). Count the words before returning JSON; never return a shorter script.
- Hook in the first sentence; explain the fact clearly; end with a memorable payoff, not a subscribe request.
- Split into 6-9 scenes. Each scene must have narration plus a concrete visual_query for relevant,
  searchable real footage (not generic queries). Vary wide, medium and close-up visual ideas.
- Keep visual queries literal and filmable. Do not request text baked into footage.
- {CFG['extra_rules']}

Return ONLY JSON:
{{"topic": str, "title": str (max 80 chars, no hashtags), "description": str,
 "tags": [str], "hook_style": str, "sources": [str],
 "scenes": [{{"narration": str, "visual_query": str}}]}}"""
    p = gemini(prompt)
    assert 6 <= len(p["scenes"]) <= 9, "scene count outside 6-9"
    word_count = sum(len(sc["narration"].split()) for sc in p["scenes"])
    if word_count < 140:
        raise RuntimeError(f"Gemini script too short ({word_count} words; need at least 140). Preview stopped rather than producing an undersized Short.")
    assert p.get("sources") and len(p["sources"]) >= 2, "credible source URLs required"
    assert all(sc.get("narration") and sc.get("visual_query") for sc in p["scenes"]), "incomplete scene"
    p["description"] = p.get("description", "").strip() + "\n\nSources:\n" + "\n".join(p["sources"][:3])
    return p


# ---------- 2. voice ----------
async def tts(text, path):
    comm = edge_tts.Communicate(text, CFG["voice"], rate=CFG.get("rate", "+0%"),
                                boundary="WordBoundary")
    words = []
    with open(path, "wb") as f:
        async for ch in comm.stream():
            if ch["type"] == "audio":
                f.write(ch["data"])
            elif ch["type"] == "WordBoundary":
                words.append((ch["text"], ch["offset"] / 1e7, ch["duration"] / 1e7))
    return words


# ---------- 3. footage ----------
def fetch_clip(query, out, used, fallback_clips):
    """Fetch relevant stock footage, then degrade gracefully instead of aborting."""
    api_key = os.environ.get("COVERR_API_KEY", "")
    headers = {"x-api-key": api_key} if api_key else {}
    words = [w for w in query.replace(",", " ").split() if len(w) > 2]
    short_query = " ".join(words[-4:]) if words else CFG.get("fallback_query", "nature")
    # Try concise subject keywords as well as the full cinematic prompt;
    # stock libraries often return nothing for long, overly specific searches.
    keywords = [w.strip(".,!?") for w in query.lower().split()
                if len(w.strip(".,!?")) > 3]
    subject_queries = keywords[-5:] + ["animals", "wildlife", "nature"]
    queries = list(dict.fromkeys([
        query, short_query, *subject_queries,
        CFG.get("fallback_query", "nature"),
    ]))
    for q in queries:
        try:
            response = requests.get(
                "https://api.coverr.co/videos", headers=headers,
                params={"query": q, "page_size": 30,
                        "filter": "is_premium:false", "urls": "true"},
                timeout=30,
            )
            response.raise_for_status()
            videos = [
                video for video in response.json().get("hits", [])
                if video.get("id") not in used
                and video.get("urls", {}).get("mp4_download")
            ]
            if not videos:
                print(f"No Coverr results for: {q}")
                continue
            videos.sort(key=lambda video: not video.get("is_vertical", False))
            candidates = random.sample(videos[:min(10, len(videos))], min(5, len(videos)))
            for video in candidates:
                try:
                    download = requests.get(video["urls"]["mp4_download"], timeout=180)
                    download.raise_for_status()
                    if len(download.content) < 100_000:
                        continue
                    out.write_bytes(download.content)
                    used.add(video["id"])
                    fallback_clips.append(out)
                    print(f"Using Coverr footage for: {q}")
                    return
                except requests.RequestException as exc:
                    print(f"Coverr clip download failed; trying another: {exc}")
        except (requests.RequestException, ValueError) as exc:
            print(f"Coverr search failed for '{q}': {exc}")

    if fallback_clips:
        source = random.choice(fallback_clips)
        shutil.copy2(source, out)
        print(f"Using previously downloaded footage as fallback for: {query}")
        return

    print(f"WARNING: no stock footage available for '{query}'; using generated fallback background")
    run("ffmpeg", "-y", "-loglevel", "error", "-f", "lavfi", "-i",
        "color=c=0x172235:s=1080x1920:r=30,noise=alls=5:allf=t+u",
        "-t", "8", "-vf",
        "drawbox=x='(w-260)/2+80*sin(t/2)':y=420:w=260:h=260:color=0x344b68@0.35:t=fill,format=yuv420p",
        "-an", "-c:v", "libx264", "-preset", "veryfast", out)


# ---------- 4. captions + assembly ----------
def ass_time(t):
    return f"{int(t // 3600)}:{int(t % 3600 // 60):02d}:{t % 60:05.2f}"


ASS_HEAD = """[Script Info]
ScriptType: v4.00+
PlayResX: 1080
PlayResY: 1920

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Default,DejaVu Sans,84,&H00FFFFFF,&H000000FF,&H00000000,&H64000000,1,0,0,0,100,100,0,0,1,7,2,2,60,60,620,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
"""


def write_ass(all_words, path):
    groups = [all_words[i:i + 3] for i in range(0, len(all_words), 3)]
    lines = [ASS_HEAD]
    for i, g in enumerate(groups):
        start = g[0][1]
        end = groups[i + 1][0][1] if i + 1 < len(groups) else g[-1][1] + g[-1][2]
        text = " ".join(w[0] for w in g).upper().replace("{", "").replace("}", "")
        lines.append(f"Dialogue: 0,{ass_time(start)},{ass_time(end)},Default,,0,0,0,,{text}\n")
    path.write_text("".join(lines))


def build_video(p):
    if WORK.exists():
        shutil.rmtree(WORK)
    WORK.mkdir()
    used, fallback_clips, all_words, offset = set(), [], [], 0.0
    scene_vids, scene_auds = [], []

    for i, sc in enumerate(p["scenes"]):
        aud, raw, vid = WORK / f"a{i}.mp3", WORK / f"c{i}.mp4", WORK / f"s{i}.mp4"
        words = asyncio.run(tts(sc["narration"], aud))
        d = duration(aud) + 0.15
        all_words += [(w, s + offset, dur) for w, s, dur in words]
        offset += d
        fetch_clip(sc["visual_query"], raw, used, fallback_clips)
        run("ffmpeg", "-y", "-loglevel", "error", "-stream_loop", "-1", "-i", raw,
            "-t", f"{d:.2f}", "-an",
            "-vf", "scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,zoompan=z='min(zoom+0.0007,1.035)':d=1:s=1080x1920:fps=30,setsar=1",
            "-c:v", "libx264", "-preset", "veryfast", "-pix_fmt", "yuv420p", vid)
        # pad audio so it matches the scene length exactly
        padded = WORK / f"p{i}.m4a"
        run("ffmpeg", "-y", "-loglevel", "error", "-i", aud, "-af", "apad",
            "-t", f"{d:.2f}", "-c:a", "aac", "-ar", "44100", padded)
        scene_vids.append(vid)
        scene_auds.append(padded)

    def concat(files, out):
        lst = WORK / (out.stem + ".txt")
        lst.write_text("".join(f"file '{f.resolve()}'\n" for f in files))
        run("ffmpeg", "-y", "-loglevel", "error", "-f", "concat", "-safe", "0",
            "-i", lst, "-c", "copy", out)

    concat(scene_vids, WORK / "video.mp4")
    concat(scene_auds, WORK / "audio.m4a")
    ass = WORK / "subs.ass"
    write_ass(all_words, ass)

    final = WORK / "final.mp4"
    # Quiet original ambient bed: synthesized locally, so no music licensing/API dependency.
    bed = WORK / "ambient.m4a"
    total = max(1.0, offset)
    run("ffmpeg", "-y", "-loglevel", "error",
        "-f", "lavfi", "-i", f"anoisesrc=color=brown:amplitude=0.08:duration={total:.2f}:sample_rate=44100",
        "-af", "lowpass=f=180,volume=0.10,afade=t=in:st=0:d=1.5,afade=t=out:st=0:d=2",
        "-c:a", "aac", "-b:a", "96k", bed)
    run("ffmpeg", "-y", "-loglevel", "error", "-i", WORK / "video.mp4",
        "-i", WORK / "audio.m4a", "-i", bed,
        "-filter_complex", f"[0:v]subtitles={ass}[v];[1:a][2:a]amix=inputs=2:duration=first:weights=1 0.16[a]",
        "-map", "[v]", "-map", "[a]", "-c:v", "libx264", "-preset", "veryfast",
        "-pix_fmt", "yuv420p", "-c:a", "aac", "-shortest", "-movflags", "+faststart", final)
    print(f"built {final} ({duration(final):.1f}s)")
    return final


# ---------- 5. upload ----------
def upload(path, p):
    yt = build("youtube", "v3", credentials=creds())
    title = p["title"][:90]
    if "#shorts" not in title.lower():
        title += " #Shorts"
    body = {
        "snippet": {
            "title": title,
            "description": p["description"] + "\n\nStock footage: Videos by Coverr https://coverr.co/?utm_source=shorts_bot&utm_medium=referral&utm_campaign=api\n\n#Shorts",
            "tags": p.get("tags", [])[:15],
            "categoryId": os.environ.get("YT_CATEGORY", "27"),  # 27 = Education
        },
        "status": {
            "privacyStatus": os.environ.get("PRIVACY", "private"),
            "selfDeclaredMadeForKids": False,
        },
    }
    media = MediaFileUpload(str(path), mimetype="video/mp4", resumable=True)
    req = yt.videos().insert(part="snippet,status", body=body, media_body=media)
    resp = None
    while resp is None:
        _, resp = req.next_chunk()
    print("uploaded", resp["id"])
    return resp["id"]


TIME_SLOTS = ["08:00", "12:00", "16:00", "20:00"]  # India time


def choose_posting_slots(h, available_slots):
    # Select two distinct daily slots. First give under-tested slots priority;
    # after each slot has two age-matched trials, use an explore/exploit score.
    if not available_slots:
        return []

    results = {slot: [] for slot in TIME_SLOTS}
    for video in h:
        slot = video.get("posting_slot")
        if slot not in results:
            continue
        snap = next((s for s in video.get("snapshots", [])
                     if s.get("age_days") == 2), None)
        if snap is not None:
            results[slot].append(int(snap.get("views", 0)))

    import math
    counts = {slot: len(results[slot]) for slot in available_slots}
    if min(counts.values()) < 2:
        ordered = sorted(available_slots, key=lambda slot: (counts[slot], random.random()))
        return ordered[:2]

    total = sum(counts.values())
    scores = {}
    for slot in available_slots:
        values = results[slot]
        average = sum(values) / len(values)
        exploration = 100 * math.sqrt(2 * math.log(total + 1) / len(values))
        scores[slot] = average + exploration
    return sorted(available_slots, key=lambda slot: scores[slot], reverse=True)[:2]


def read_schedule():
    if SCHEDULE.exists():
        return json.loads(SCHEDULE.read_text())
    return {}


def write_schedule(data):
    SCHEDULE.parent.mkdir(parents=True, exist_ok=True)
    SCHEDULE.write_text(json.dumps(data, indent=2))


def preview():
    h = load()
    p = plan(h)
    print("PREVIEW ONLY — no upload will occur")
    print("plan:", p["title"], "|", p["hook_style"])
    print("sources:", p.get("sources", []))
    final = build_video(p)
    print("Preview ready:", final)


def make(posting_slot=None):
    h = load()
    p = plan(h)
    print("plan:", p["title"], "|", p["hook_style"])
    final = build_video(p)
    vid = upload(final, p)
    h.append({"video_id": vid, "title": p["title"], "topic": p["topic"],
              "hook_style": p["hook_style"], "date": dt.date.today().isoformat(),
              "posting_slot": posting_slot, "stats": {}})
    save(h)


def scheduled():
    now = dt.datetime.now(ZoneInfo("Asia/Kolkata"))
    today = now.date().isoformat()
    current_slot = now.strftime("%H:00")
    schedule = read_schedule()

    # Freeze today's two choices on the first scheduled run so all four
    # workflow invocations agree on the same daily plan.
    if schedule.get("date") != today:
        available = [slot for slot in TIME_SLOTS if slot >= current_slot]
        selected = choose_posting_slots(load(), available)
        schedule = {"date": today, "slots": selected, "completed": []}
        write_schedule(schedule)
        print("Created today's adaptive schedule:", selected)

    selected_slots = schedule.get("slots", [])
    completed = schedule.setdefault("completed", [])
    print(f"Adaptive timing: selected {selected_slots} IST; current slot {current_slot} IST")
    if current_slot not in selected_slots:
        print("This is not one of today's selected posting windows; skipping.")
        return
    if current_slot in completed:
        print("This posting window has already uploaded today; skipping duplicate.")
        return

    analyze()
    make(current_slot)
    completed.append(current_slot)
    write_schedule(schedule)
    print("Completed today's posting slots:", completed)


# ---------- 6. analytics feedback ----------
def analyze():
    h = load()
    if not h:
        print("no videos to analyze")
        return
    yt = build("youtube", "v3", credentials=creds())
    ya = build("youtubeAnalytics", "v2", credentials=creds())
    by_id = {v["video_id"]: v for v in h}
    ids = list(by_id)
    today = dt.date.today()

    for i in range(0, len(ids), 50):
        r = yt.videos().list(part="statistics", id=",".join(ids[i:i + 50])).execute()
        for it in r.get("items", []):
            st = it["statistics"]
            v = by_id[it["id"]]
            current = {
                "views": int(st.get("viewCount", 0)),
                "likes": int(st.get("likeCount", 0)),
                "comments": int(st.get("commentCount", 0)),
            }
            v.setdefault("stats", {}).update(current)
            age = (today - dt.date.fromisoformat(v["date"])).days
            snapshots = v.setdefault("snapshots", [])
            # One snapshot per age-day; reruns update that day's values.
            existing = next((x for x in snapshots if x.get("age_days") == age), None)
            snapshot = {"date": today.isoformat(), "age_days": age, **current}
            if existing is None:
                snapshots.append(snapshot)
            else:
                existing.update(snapshot)

    for v in h:
        age = (today - dt.date.fromisoformat(v["date"])).days
        if age < 2 or age > 60:
            continue
        try:
            r = ya.reports().query(
                ids="channel==MINE", startDate=v["date"], endDate=today.isoformat(),
                metrics="averageViewPercentage,averageViewDuration",
                filters=f"video=={v['video_id']}").execute()
            row = (r.get("rows") or [[None, None]])[0]
            v["stats"]["avg_pct"], v["stats"]["avg_sec"] = row[0], row[1]
        except Exception as e:
            print("analytics skipped for", v["video_id"], e)

    save(h)
    print("analyzed", len(h), "videos; stored age-based snapshots")


if __name__ == "__main__":
    {"make": make, "preview": preview, "analyze": analyze, "scheduled": scheduled}[sys.argv[1]]()
