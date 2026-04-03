import os
import subprocess


def speak(text: str, voice: str | None = None) -> None:
    """
    macOS text-to-speech using 'say'
    """
    if not text.strip():
        return
    cmd = ["say"]
    if voice:
        cmd += ["-v", voice]
    cmd.append(text)
    subprocess.run(cmd, check=False)


def is_macos() -> bool:
    return os.uname().sysname == "Darwin"
