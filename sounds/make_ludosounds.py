# make_ludosounds.py
import math
import os
import random
import shutil
import struct
import subprocess
import tempfile
import wave

SAMPLE_RATE = 44100
OUT_DIR = "sounds"

def save_mp3(filename, samples):
    os.makedirs(OUT_DIR, exist_ok=True)
    mp3_path = os.path.join(OUT_DIR, filename)

    # Alte gleichnamige .wav-Datei entfernen, falls noch vorhanden
    old_wav = os.path.splitext(mp3_path)[0] + ".wav"
    if os.path.exists(old_wav):
        os.remove(old_wav)

    ffmpeg_exe = shutil.which("ffmpeg")
    if not ffmpeg_exe:
        raise RuntimeError(
            "FFmpeg nicht gefunden. Bitte entweder FFmpeg installieren oder 'pip install lameenc' ausführen."
        )

    with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as tmp:
        tmp_wav = tmp.name

    try:
        with wave.open(tmp_wav, "w") as wf:
            wf.setnchannels(1)
            wf.setsampwidth(2)
            wf.setframerate(SAMPLE_RATE)
            raw = bytearray()
            for s in samples:
                clamped = max(-1.0, min(1.0, s))
                raw.extend(struct.pack("<h", int(clamped * 32767)))
            wf.writeframes(raw)

        subprocess.run(
            [ffmpeg_exe, "-y", "-loglevel", "error", "-i", tmp_wav, "-b:a", "128k", mp3_path],
            check=True
        )
    finally:
        if os.path.exists(tmp_wav):
            os.remove(tmp_wav)

    print(f"Erstellt: {mp3_path} ({os.path.getsize(mp3_path)} Bytes)")

def tone(freq, duration, amp=0.5, wave_type="sine", decay=8.0, glide_to=None):
    n = int(SAMPLE_RATE * duration)
    out = []
    phase = 0.0
    for i in range(n):
        prog = i / max(1, n - 1)
        cur_freq = freq if glide_to is None else freq + (glide_to - freq) * prog
        phase += 2.0 * math.pi * cur_freq / SAMPLE_RATE
        env = math.exp(-decay * prog) * min(1.0, i / (SAMPLE_RATE * 0.005 + 1))

        if wave_type == "sine":
            val = math.sin(phase)
        elif wave_type == "triangle":
            val = 2.0 * abs(2.0 * ((phase / (2.0 * math.pi)) % 1.0) - 1.0) - 1.0
        elif wave_type == "square":
            val = 1.0 if math.sin(phase) >= 0 else -1.0
        else:
            val = random.uniform(-1.0, 1.0)

        out.append(val * amp * env)
    return out

def silence(duration):
    return [0.0] * int(SAMPLE_RATE * duration)

def build_all_sounds():
    random.seed(42)

    roll_samples = []
    for _ in range(6):
        f = random.uniform(420, 680)
        click = tone(f, 0.045, amp=0.45, wave_type="triangle", decay=18.0, glide_to=f * 0.7)
        noise = tone(1000, 0.03, amp=0.25, wave_type="noise", decay=22.0)
        mixed = [a + b for a, b in zip(click, noise + silence(0.015))]
        roll_samples.extend(mixed)
        roll_samples.extend(silence(random.uniform(0.025, 0.045)))
    save_mp3("dice-roll.mp3", roll_samples)

    six_samples = (
        tone(523.25, 0.11, amp=0.45, wave_type="triangle", decay=6.0) +
        tone(659.25, 0.11, amp=0.45, wave_type="triangle", decay=6.0) +
        tone(783.99, 0.24, amp=0.55, wave_type="triangle", decay=5.0)
    )
    save_mp3("dice-six.mp3", six_samples)

    step_click = tone(340, 0.065, amp=0.55, wave_type="triangle", decay=20.0, glide_to=190)
    step_tap = tone(1200, 0.025, amp=0.2, wave_type="noise", decay=25.0) + silence(0.04)
    save_mp3("piece-step.mp3", [a + b for a, b in zip(step_click, step_tap)])

    deploy_samples = (
        tone(392.00, 0.10, amp=0.45, wave_type="triangle", decay=7.0) +
        tone(523.25, 0.18, amp=0.50, wave_type="triangle", decay=6.0)
    )
    save_mp3("piece-deploy.mp3", deploy_samples)

    kick_samples = (
        tone(220.0, 0.12, amp=0.65, wave_type="square", decay=10.0, glide_to=75.0) +
        tone(110.0, 0.22, amp=0.60, wave_type="triangle", decay=8.0, glide_to=55.0)
    )
    save_mp3("piece-kick.mp3", kick_samples)

    goal_samples = (
        tone(523.25, 0.10, amp=0.45, wave_type="sine", decay=6.0) +
        tone(659.25, 0.10, amp=0.45, wave_type="sine", decay=6.0) +
        tone(783.99, 0.12, amp=0.45, wave_type="sine", decay=6.0) +
        tone(1046.50, 0.28, amp=0.55, wave_type="sine", decay=4.5)
    )
    save_mp3("piece-goal.mp3", goal_samples)

    win_samples = (
        tone(523.25, 0.13, amp=0.5, wave_type="triangle", decay=5.0) +
        tone(659.25, 0.13, amp=0.5, wave_type="triangle", decay=5.0) +
        tone(783.99, 0.13, amp=0.5, wave_type="triangle", decay=5.0) +
        tone(1046.50, 0.22, amp=0.55, wave_type="triangle", decay=4.0) +
        silence(0.04) +
        tone(783.99, 0.12, amp=0.5, wave_type="triangle", decay=5.0) +
        tone(1046.50, 0.42, amp=0.6, wave_type="triangle", decay=3.5)
    )
    save_mp3("player-win.mp3", win_samples)

if __name__ == "__main__":
    build_all_sounds()
