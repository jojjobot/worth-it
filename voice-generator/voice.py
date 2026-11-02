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
# After every sentence. Kokoro only pauses where it splits a long text into chunks, so inside a chunk
# the full stops ran on with gaps under 0.2 s (the user: "doesn't understand when to make pauses").
# Each sentence is now read on its own and followed by this; a one- or two-word fragment ("Zero.") by less.
SENTENCE_PAUSE = 0.35
FRAGMENT_PAUSE = 0.15
# The hook: the opening words are read this much faster, so the first 3 seconds have more energy.
HOOK_WORDS = 8
HOOK_SPEEDUP = 1.06
TARGET_LUFS = -14.0
TARGET_TP = -1.5  # a little under YouTube's -1 dBTP, so MP3 encoding cannot push it over
DEFAULTS = {"voice": "am_michael", "speed": 1.0, "target_seconds": 45}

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
        return {**DEFAULTS, **json.loads(CONFIG.read_text(encoding="utf-8"))}
    except (OSError, ValueError):
        return dict(DEFAULTS)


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


def speak(k: Kokoro, text: str, voice: str, speed: float) -> tuple[np.ndarray, int]:
    lang = lang_of(voice)
    style = style_of(k, voice)
    rate = 24000
    chunks: list[np.ndarray] = []
    hook_left = HOOK_WORDS
    for part, beat in pieces(text):
        sentences = [s for s in re.split(r"(?<=[.!?])\s+", part) if s.strip()]
        for i, sentence in enumerate(sentences):
            # The hook: the opening sentences up to HOOK_WORDS words are read a little faster.
            sp = speed * HOOK_SPEEDUP if hook_left > 0 else speed
            hook_left -= words_in(sentence)
            samples, rate = k.create(sentence, voice=style, speed=min(sp, 2.0), lang=lang)
            chunks.append(np.asarray(samples, dtype=np.float32))
            last = i == len(sentences) - 1
            # The last sentence before a "..." gets the long beat; the very end of the script gets nothing.
            gap = (PAUSE if beat else 0.0) if last else FRAGMENT_PAUSE if words_in(sentence) <= 2 else SENTENCE_PAUSE
            if gap:
                chunks.append(np.zeros(int(gap * rate), dtype=np.float32))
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
        "acompressor=threshold=-24dB:ratio=3:attack=5:release=80:makeup=2,"
        "alimiter=limit=0.6:attack=2:release=50:level=false")


def finish(ff: str, raw: Path, wav: Path, mp3: Path | None) -> dict:
    """Trim the silence at both ends, normalise to -14 LUFS / -1.5 dBTP (two passes), write WAV (+ MP3)."""
    first = subprocess.run([ff, "-hide_banner", "-nostats", "-i", str(raw), "-af",
                            f"{TRIM},loudnorm=I={TARGET_LUFS}:TP={TARGET_TP}:LRA=11:print_format=json", "-f", "null", "-"],
                           capture_output=True, text=True, encoding="utf-8", errors="replace")
    m = json.loads(first.stderr[first.stderr.rfind("{"):first.stderr.rfind("}") + 1])
    norm = (f"{TRIM},loudnorm=I={TARGET_LUFS}:TP={TARGET_TP}:LRA=11:measured_I={m['input_i']}:measured_TP={m['input_tp']}"
            f":measured_LRA={m['input_lra']}:measured_thresh={m['input_thresh']}:offset={m['target_offset']}:linear=true")
    subprocess.run([ff, "-y", "-v", "error", "-i", str(raw), "-af", norm, "-ar", "48000", "-c:a", "pcm_s16le", str(wav)], check=True)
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
