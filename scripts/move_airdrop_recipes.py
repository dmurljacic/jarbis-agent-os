import os
import time
import shutil
from pathlib import Path
from watchdog.observers import Observer
from watchdog.events import FileSystemEventHandler

DOWNLOADS = Path.home() / "Downloads"
DEST = DOWNLOADS / "RecipeInbox"
DEST.mkdir(parents=True, exist_ok=True)

IMAGE_EXTS = {".png", ".jpg", ".jpeg", ".webp", ".heic", ".tif", ".tiff"}

def looks_like_recipe_filename(name: str) -> bool:
    n = name.lower()
    # you can tweak these triggers
    return any(k in n for k in ["recipe", "ingredients", "directions", "cook", "skylight", "img_", "screenshot"])

class Handler(FileSystemEventHandler):
    def on_created(self, event):
        if event.is_directory:
            return
        src = Path(event.src_path)
        if src.suffix.lower() not in IMAGE_EXTS:
            return

        # AirDrop / Photos may still be writing the file
        time.sleep(1.0)

        # Only move if it "looks recipe-ish". You can loosen this later.
        if not looks_like_recipe_filename(src.name):
            return

        dst = DEST / src.name
        try:
            # If name conflict, append timestamp
            if dst.exists():
                dst = DEST / f"{src.stem}_{int(time.time())}{src.suffix}"
            shutil.move(str(src), str(dst))
            print(f"Moved → {dst}")
        except Exception as e:
            print(f"Move failed for {src}: {e}")

def main():
    print(f"Watching Downloads for recipe images → {DEST}")
    observer = Observer()
    observer.schedule(Handler(), str(DOWNLOADS), recursive=False)
    observer.start()
    try:
        while True:
            time.sleep(1)
    except KeyboardInterrupt:
        observer.stop()
    observer.join()

if __name__ == "__main__":
    main()
