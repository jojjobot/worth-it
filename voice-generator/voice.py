"""
Voice Generator - script in, finished voiceover out, with Kokoro-82M (Apache 2.0) running locally.

  python voice.py voices                      list the English voices
  python voice.py audition [script.txt]       samples for the audition voices at 1.0 and 1.1 -> voice-auditions/
  python voice.py make <script.txt>           voiceover with the default voice -> voiceovers/<title>.wav + .mp3
  python voice.py pick <voice> <speed>        save the default voice and speed (config.json)

A script file may start with a line "TITLE: ..." - that names the output; otherwise the file name does.
"..." (or the single character "…") is a dramatic pause: PAUSE seconds of silence, longer than a comma.
Every output: silence trimmed at both ends, then two-pass loudness normalisation to -14 LUFS, true peak -1.5 dBTP.
"""
import json
import math
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

import numpy as np
import soundfile as sf
from kokoro_onnx import Kokoro

HERE = Path(__file__).resolve().parent
MODEL = HERE / "models" / "kokoro-v1.0.onnx"
VOICES = HERE / "models" / "voices-v1.0.bin"
CONFIG = HERE / "config.json"
AUDITIONS = HERE / "voice-auditions"
VOICEOVERS = HERE / "voiceovers"

# A "..." beat: noticeably longer than a comma (Kokoro's own comma pause is ~0.2-0.3 s).
PAUSE = 0.55
# After every sentence and at every comma. The model file must be the one that reports DURATIONS
# (release model-files-v1.1, outputs waveform + duration): then Kokoro places these pauses itself while
# reading the text in one flow. The first file (v1.0 release, output "audio") could only pause where it
# split a long text, so full stops ran on with gaps under 0.2 s (the user: "doesn't understand when to
# make pauses"); reading sentence by sentence instead made short lines ("Last pick.") end going UP.
SENTENCE_PAUSE = 0.3
COMMA_PAUSE = 0.15
# The hook: the opening words are read this much faster, so the first 3 seconds have more energy.
HOOK_WORDS = 8
HOOK_SPEEDUP = 1.06
TARGET_LUFS = -14.0
TARGET_TP = -1.5  # a little under YouTube's -1 dBTP, so MP3 encoding cannot push it over
# Pause lengths in seconds (2026-11-03, the user: "it seems super rushed" at 0.3 / 0.15 / 0.55) - tune them in config.json.
DEFAULTS = {"voice": "am_michael", "speed": 1.0, "target_seconds": 45, "sentence_pause": 0.55, "comma_pause": 0.22, "beat_pause": 0.95}

# Audition: mostly male storytellers, plus two female voices for comparison.
AUDITION_VOICES = ["am_michael", "am_adam", "am_fenrir", "am_puck", "bm_george", "bm_lewis", "bm_fable", "af_heart", "af_bella"]
AUDITION_SPEEDS = [1.0, 1.1]

TEST_SCRIPT = (
    "Broccoli. Easy. A whole lemon. Like water. Then the chili challenge. You cry anyway. Most people have up to ten "
    "thousand taste buds. You? Zero. Chili still burns. That's pain, not taste. No taste... no alarm. So what if you had "
    "zero taste buds? Sour warns about spoiled food. Bitter warns about poison. Both alarms... gone. Breakfast. Oli waits "
    "for his cereal box story. The milk tastes like nothing. Shrug... or check for Oli? You read the carton. A week out "
    "of date. You swap it. No taste... no alarm. So you become the alarm. What would you eat first? Tell us in the "
    "comments, and subscribe for more."
)


def ffmpeg() -> str:
    path = shutil.which("ffmpeg")
    if path:
        return path
    found = sorted((Path.home() / "AppData/Local/Microsoft/WinGet/Packages").glob("Gyan.FFmpeg*/**/bin/ffmpeg.exe"))
    if found:
        return str(found[-1])
    sys.exit("ffmpeg was not found. Install it with:  winget install Gyan.FFmpeg")


def load_config() -> dict:
    try:
        cfg = {**DEFAULTS, **json.loads(CONFIG.read_text(encoding="utf-8"))}
    except (OSError, ValueError):
        cfg = dict(DEFAULTS)
    use_pauses(cfg)
    return cfg


def use_pauses(cfg: dict) -> None:
    """The pause lengths from the config (full stop / comma / "...") replace the built-in ones for this run."""
    global SENTENCE_PAUSE, COMMA_PAUSE, PAUSE
    SENTENCE_PAUSE = float(cfg.get("sentence_pause", SENTENCE_PAUSE))
    COMMA_PAUSE = float(cfg.get("comma_pause", COMMA_PAUSE))
    PAUSE = float(cfg.get("beat_pause", PAUSE))


def lang_of(voice: str) -> str:
    return "en-gb" if voice.startswith("b") else "en-us"


def blend_parts(spec: str) -> list[tuple[str, float]]:
    """'am_michael' or a BLEND like 'am_michael:60+am_puck:40' -> [(name, share)], shares adding up to 1."""
    parts = []
    for p in spec.split("+"):
        name, _, w = p.strip().partition(":")
        parts.append((name.strip(), float(w) if w else 1.0))
    total = sum(w for _, w in parts)
    return [(n, w / total) for n, w in parts]


def style_of(k: Kokoro, spec: str):
    """A voice name as is, or a blend mixed from the voices' own style vectors."""
    parts = blend_parts(spec)
    if len(parts) == 1:
        return parts[0][0]
    return sum(w * k.get_voice_style(n) for n, w in parts).astype(np.float32)


def english_voices(k: Kokoro) -> list[str]:
    return sorted(v for v in k.get_voices() if v[:2] in ("af", "am", "bf", "bm"))


def words_in(text: str) -> int:
    return len(re.findall(r"[A-Za-z0-9']+", text))


def pieces(text: str) -> list[tuple[str, bool]]:
    """The script split at every '...': (text, pause after it?)."""
    text = re.sub(r"\s+", " ", text.replace("\u2026", "...")).strip()
    parts = re.split(r"\s*\.{3,}\s*", text)
    out = []
    for i, p in enumerate(parts):
        if p.strip():
            out.append((p.strip(), i < len(parts) - 1))
    return out


def tight(a: np.ndarray, rate: int) -> tuple[np.ndarray, float]:
    """Cut the silence Kokoro leaves at the start and end (~0.1 s / ~0.25 s), keeping a hair of it, so the
    pauses between stretches are exactly the ones we add. Returns the audio and how many seconds were cut
    off the front (to shift the timings)."""
    loud = np.where(np.abs(a) > 10 ** (-45 / 20))[0]
    if not len(loud):
        return a, 0.0
    first = max(0, loud[0] - int(0.02 * rate))
    return a[first: loud[-1] + int(0.06 * rate)], first / rate


NEW_BEAT = re.compile(r"^(and|but|so|then|now|until|or)\b", re.I)


def pause_plan(text: str) -> list[float]:
    """How long to pause at each punctuation mark of `text`, in order - VARIED like a narrator, not one fixed length
    (2026-11-03, the user: "the pauses are weird"; measured on the reference narrator's opening: 0.1-0.65 s, short
    where sentences flow on, long on a beat). A question or a sentence that turns the story ("And...", "But...",
    "So...") gets a longer beat, a punchy fragment (<= 3 words) a bit more than a plain sentence, and every pause
    is nudged +-12% so the rhythm never ticks like a metronome."""
    marks = list(re.finditer(r"[.!?,;:]", text))
    plan = []
    for i, m in enumerate(marks):
        if m.group() in ",;:":
            plan.append(COMMA_PAUSE)
            continue
        start = 0
        for prev in reversed(marks[:i]):
            if prev.group() in ".!?":
                start = prev.end()
                break
        sentence = text[start:m.start()].strip()
        after = text[m.end():].strip()
        want = SENTENCE_PAUSE
        if m.group() == "?":
            want = SENTENCE_PAUSE * 1.45
        elif len(re.findall(r"[A-Za-z0-9']+", sentence)) <= 3 and after:
            want = SENTENCE_PAUSE * 1.2
        if NEW_BEAT.match(after):
            want = max(want, SENTENCE_PAUSE * 1.45)
        nudge = 1 + 0.12 * math.sin(len(sentence) * 2.3 + i * 1.7)
        plan.append(round(want * nudge, 3))
    return plan


def place_pauses(a: np.ndarray, rate: int, timings, plan: list[float] | None = None) -> tuple[np.ndarray, list[float]]:
    """Make the pause after every ".", "!", "?" SENTENCE_PAUSE long and after every "," COMMA_PAUSE long.
    Kokoro's own pause option only lengthens a gap it can find, and it often leaves none at all ("Pick up
    game. Last pick." ran together, measured: no silence at the full stop). So: a quiet stretch within
    0.15 s of the mark is lengthened to the wanted length; none there = the pause is inserted at the mark's
    own time, with 10 ms fades so nothing clicks. Returns the audio and the time each sentence ends."""
    frame = int(0.01 * rate)
    n = len(a) // frame
    level = np.sqrt((a[:n * frame].reshape(n, frame) ** 2).mean(1)) if n else np.zeros(0)
    # -52 dB (was -40): counted at -40, fading word endings that the compressor and levelling later lift into
    # earshot passed for silence, so seven full stops came out 0.25-0.45 s instead of the wanted length (2026-11-03).
    quiet = level <= (level.max() if n else 0) * 10 ** (-52 / 20)
    edits = []  # (sample where silence goes, seconds to add)
    # Every mark except one at the very end of the text (the stretch's own end needs no pause inside it).
    every = [t for t in timings if t.phoneme and t.phoneme in ".!?,;:"]
    marks = [(j, t) for j, t in enumerate(every) if t.start < len(a) / rate - 0.15]
    for j, t in marks:
        want = SENTENCE_PAUSE if t.phoneme in ".!?" else COMMA_PAUSE
        if plan and len(plan) == len(every):
            want = plan[j]
        if want <= 0:
            continue
        at = int(t.start / 0.01)
        near = [i for i in range(max(0, at - 20), min(n, at + 21)) if quiet[i]]
        if near:
            # The LONGEST quiet stretch near the mark is the real gap between sentences. The NEAREST one was sometimes
            # a dip inside a word (the stop in "buds"), so the pause went mid-word and the real gap stayed short
            # (2026-11-03: seven full stops measured 0.25-0.45 s instead of 0.55).
            runs = []
            for i in near:
                s = e = i
                while s > 0 and quiet[s - 1]:
                    s -= 1
                while e + 1 < n and quiet[e + 1]:
                    e += 1
                runs.append((e - s + 1, -abs((s + e) // 2 - at), s, e))
            _, _, s, e = max(runs)
            have = (e - s + 1) * 0.01
            if have < want:
                edits.append(((s + e + 1) // 2 * frame, want - have, t.phoneme in ".!?"))
            elif t.phoneme in ".!?":
                edits.append(((s + e + 1) // 2 * frame, 0.0, True))
        else:
            edits.append((int(t.start * rate), want, t.phoneme in ".!?"))
    out, ends, prev, added, fade_in = [], [], 0, 0.0, False
    fade = int(0.01 * rate)
    for pos, extra, sentence_end in sorted(edits) + [(len(a), 0.0, False)]:
        piece = a[prev:pos].copy()
        if fade_in and len(piece) > fade:
            piece[:fade] *= np.linspace(0, 1, fade)
        if extra > 0 and len(piece) > fade:
            piece[-fade:] *= np.linspace(1, 0, fade)
        out.append(piece)
        if extra > 0:
            out.append(np.zeros(int(extra * rate), dtype=np.float32))
        added += extra
        fade_in = extra > 0
        if sentence_end:
            ends.append(pos / rate + added)
        prev = pos
    return np.concatenate(out), ends


def speak(k: Kokoro, text: str, voice: str, speed: float, spans: list | None = None) -> tuple[np.ndarray, int]:
    """The script as audio. Kokoro reads each stretch between "..." in ONE flow (so short lines fall at the end
    like the rest) and places SENTENCE_PAUSE / COMMA_PAUSE itself from its duration output. If `spans` is a
    list, (start, end incl. its pause) in seconds is added per sentence, from those timings."""
    lang = lang_of(voice)
    style = style_of(k, voice)
    rate = 24000
    chunks: list[np.ndarray] = []
    first_piece = True

    def add(text: str, sp: float, gap_after: float) -> None:
        nonlocal rate
        # Raw reading (no pauses of the library's own), then our pauses placed from the timings.
        samples, rate, timings = k.create_timed(text, voice=style, speed=min(sp, 2.0), lang=lang,
                                                sentence_pause=0.0, clause_pause=0.0)
        paused, ends = place_pauses(np.asarray(samples, dtype=np.float32), rate, timings, pause_plan(text))
        audio, cut = tight(paused, rate)
        start = sum(len(c) for c in chunks) / rate
        chunks.append(audio)
        if gap_after:
            chunks.append(np.zeros(int(gap_after * rate), dtype=np.float32))
        if spans is not None:
            prev = start
            for e in ends:
                spans.append((prev, start + e - cut))
                prev = start + e - cut
            spans.append((prev, start + (len(audio) + int(gap_after * rate)) / rate))

    for part, beat in pieces(text):
        end_gap = PAUSE if beat else 0.0
        if first_piece:
            first_piece = False
            # The hook: the opening sentences up to HOOK_WORDS words are read a little faster.
            sentences = [s for s in re.split(r"(?<=[.!?])\s+", part) if s.strip()]
            hook, n = [], 0
            while sentences and n < HOOK_WORDS:
                hook.append(sentences.pop(0))
                n += words_in(hook[-1])
            if sentences:
                add(" ".join(hook), speed * HOOK_SPEEDUP, SENTENCE_PAUSE)
                add(" ".join(sentences), speed, end_gap)
            else:
                add(" ".join(hook), speed * HOOK_SPEEDUP, end_gap)
        else:
            add(part, speed, end_gap)
    return np.concatenate(chunks), rate


def measure(ff: str, path: Path) -> dict:
    """Integrated loudness, true peak and duration of a file."""
    r = subprocess.run([ff, "-hide_banner", "-nostats", "-i", str(path), "-af", "ebur128=peak=true", "-f", "null", "-"],
                       capture_output=True, text=True, encoding="utf-8", errors="replace")
    log = r.stderr
    summary = log[log.rfind("Summary:"):]
    lufs = re.search(r"I:\s+(-?[\d.]+) LUFS", summary)
    peak = re.search(r"Peak:\s+(-?[\d.]+|-inf) dBFS", summary)
    dur = re.search(r"Duration: (\d+):(\d+):([\d.]+)", log)
    seconds = int(dur.group(1)) * 3600 + int(dur.group(2)) * 60 + float(dur.group(3)) if dur else 0.0
    return {
        "lufs": float(lufs.group(1)) if lufs else None,
        "true_peak": float(peak.group(1)) if peak and peak.group(1) != "-inf" else None,
        "seconds": seconds,
    }


TRIM = ("silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.05,"
        "areverse,silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.15,areverse,"
        # Gentle voice compression + a fast limiter: speech peaks are sharp, and without this the -1.5 dBTP
        # ceiling held the voices at -14.2 to -16.0 LUFS instead of -14 (measured on the first audition).
        "acompressor=threshold=-18dB:ratio=1.6:attack=15:release=150:makeup=1,"  # gentle (was 3:1): the reference narrator's loudness swings 5.4 dB, ours was squashed to 2.7 (2026-11-03)
        
        "alimiter=limit=0.6:attack=2:release=50:level=false")


def finish(ff: str, raw: Path, wav: Path, mp3: Path | None) -> dict:
    """Trim the silence at both ends, normalise to -14 LUFS / -1.5 dBTP (two passes), write WAV (+ MP3)."""
    first = subprocess.run([ff, "-hide_banner", "-nostats", "-i", str(raw), "-af",
                            f"{TRIM},loudnorm=I={TARGET_LUFS}:TP={TARGET_TP}:LRA=11:print_format=json", "-f", "null", "-"],
                           capture_output=True, text=True, encoding="utf-8", errors="replace")
    m = json.loads(first.stderr[first.stderr.rfind("{"):first.stderr.rfind("}") + 1])
    # A plain gain to the target, then a peak limiter at -1.5 dB (2026-11-03). loudnorm's own second pass refused to
    # lift the expressive (gently compressed) voice past -16/-17 LUFS; a limiter only touches the brief spikes.
    gain = TARGET_LUFS - float(m["input_i"])
    # Limiting the peaks pulls the loudness down again, so: measure, add what is missing, up to 4 rounds (+-0.3 LU).
    for _ in range(4):
        norm = (f"{TRIM},volume={gain:.2f}dB,aresample=192000,alimiter=limit={10 ** ((TARGET_TP - 0.3) / 20):.4f}"
                f":attack=1:release=60:level=false,aresample=48000")
        subprocess.run([ff, "-y", "-v", "error", "-i", str(raw), "-af", norm, "-ar", "48000", "-c:a", "pcm_s16le", str(wav)], check=True)
        got = measure(ff, wav)["lufs"]
        if got is None or abs(got - TARGET_LUFS) <= 0.3:
            break
        gain += TARGET_LUFS - got
    if mp3:
        subprocess.run([ff, "-y", "-v", "error", "-i", str(wav), "-c:a", "libmp3lame", "-b:a", "192k", str(mp3)], check=True)
    return measure(ff, wav)


def render(k: Kokoro, ff: str, text: str, voice: str, speed: float, wav: Path, mp3: Path | None) -> dict:
    samples, rate = speak(k, text, voice, speed)
    with tempfile.TemporaryDirectory() as tmp:
        raw = Path(tmp) / "raw.wav"
        sf.write(raw, samples, rate)
        info = finish(ff, raw, wav, mp3)
    info["wpm"] = words_in(text) / info["seconds"] * 60 if info["seconds"] else 0
    return info


def read_script(path: Path) -> tuple[str, str]:
    text = path.read_text(encoding="utf-8-sig")
    title = path.stem
    lines = text.splitlines()
    if lines and lines[0].strip().upper().startswith("TITLE:"):
        title = lines[0].split(":", 1)[1].strip() or title
        text = "\n".join(lines[1:])
    return title, text.strip()


def safe_name(title: str) -> str:
    name = re.sub(r'[<>:"/\\|?*]', "", title).strip().rstrip(".")
    return name or "voiceover"


def kokoro() -> Kokoro:
    if not MODEL.exists() or not VOICES.exists():
        sys.exit("The voice model is missing from the models folder (kokoro-v1.0.onnx, voices-v1.0.bin).")
    return Kokoro(str(MODEL), str(VOICES))


def main() -> None:
    args = sys.argv[1:]
    cmd = args[0] if args else "help"
    if cmd == "voices":
        k = kokoro()
        for v in english_voices(k):
            accent = "American" if v[0] == "a" else "British"
            print(f"  {v:14} {accent} {'female' if v[1] == 'f' else 'male'}")
    elif cmd == "audition":
        k, ff = kokoro(), ffmpeg()
        text = read_script(Path(args[1]))[1] if len(args) > 1 else TEST_SCRIPT
        AUDITIONS.mkdir(exist_ok=True)
        available = set(english_voices(k))
        rows = []
        for voice in [v for v in AUDITION_VOICES if v in available]:
            for speed in AUDITION_SPEEDS:
                out = AUDITIONS / f"{voice}_{speed:.1f}.wav"
                info = render(k, ff, text, voice, speed, out, None)
                rows.append((voice, speed, info))
                print(f"  {out.name:22} {info['seconds']:5.1f} s  {info['wpm']:5.0f} wpm  {info['lufs']:6.1f} LUFS  peak {info['true_peak']:5.1f} dBTP", flush=True)
        (AUDITIONS / "measurements.json").write_text(json.dumps(
            [{"voice": v, "speed": s, **i} for v, s, i in rows], indent=2), encoding="utf-8")
    elif cmd == "pick":
        voice, speed = args[1], float(args[2])
        known = english_voices(kokoro())
        missing = [n for n, _ in blend_parts(voice) if n not in known]
        if missing:
            sys.exit(f"No voice called {', '.join(missing)}. Run: python voice.py voices")
        cfg = load_config()
        cfg.update(voice=voice, speed=speed)
        CONFIG.write_text(json.dumps(cfg, indent=2), encoding="utf-8")
        print(f"Default voice is now {voice} at speed {speed}.")
    elif cmd == "make":
        cfg = load_config()
        title, text = read_script(Path(args[1]))
        if not text:
            sys.exit("The script is empty - paste your script under the TITLE line and save.")
        k, ff = kokoro(), ffmpeg()
        VOICEOVERS.mkdir(exist_ok=True)
        name = safe_name(title)
        wav, mp3 = VOICEOVERS / f"{name}.wav", VOICEOVERS / f"{name}.mp3"
        print(f"Making \"{name}\" with {cfg['voice']} at speed {cfg['speed']}...", flush=True)
        info = render(k, ff, text, cfg["voice"], float(cfg["speed"]), wav, mp3)
        print()
        print(f"  Done: {info['seconds']:.1f} seconds ({words_in(text)} words, {info['wpm']:.0f} words a minute)")
        print(f"  Loudness {info['lufs']:.1f} LUFS, peak {info['true_peak']:.1f} dBTP")
        print(f"  Saved: voiceovers\\{wav.name} and voiceovers\\{mp3.name}")
        if info["seconds"] > cfg["target_seconds"]:
            over = info["seconds"] - cfg["target_seconds"]
            print()
            print(f"  WARNING: {over:.1f} s OVER your {cfg['target_seconds']} s target. Cut some words, or pick a faster speed.")
    else:
        print(__doc__)


if __name__ == "__main__":
    main()
