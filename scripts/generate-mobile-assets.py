#!/usr/bin/env python3
"""Genera iconos y splash móviles Zoovio desde public/icon-512.png.

Los PNG nativos no viajan por el conector de GitHub (solo texto UTF-8),
así que se regeneran localmente:  python3 scripts/generate-mobile-assets.py
Requiere Pillow (pip install pillow).
"""
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SRC = Image.open(ROOT / "public/icon-512.png").convert("RGBA")
GREEN = (24, 63, 51, 255)  # identidad Zoovio #183f33


def splash(path: Path, w: int, h: int) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    canvas = Image.new("RGBA", (w, h), GREEN)
    icon = SRC.resize((min(w, h) // 2,) * 2)
    canvas.alpha_composite(icon, ((w - icon.width) // 2, (h - icon.height) // 2))
    canvas.convert("RGB").save(path)


for density, size in {"mdpi": 48, "hdpi": 72, "xhdpi": 96, "xxhdpi": 144, "xxxhdpi": 192}.items():
    base = ROOT / f"android/app/src/main/res/mipmap-{density}"
    base.mkdir(parents=True, exist_ok=True)
    for name in ("ic_launcher.png", "ic_launcher_round.png", "ic_launcher_foreground.png"):
        SRC.resize((size, size)).save(base / name)

for folder, dim in {
    "drawable": (480, 800), "drawable-land-hdpi": (800, 480),
    "drawable-land-mdpi": (480, 320), "drawable-land-xhdpi": (1280, 720),
    "drawable-land-xxhdpi": (1600, 960), "drawable-land-xxxhdpi": (1920, 1280),
    "drawable-port-hdpi": (480, 800), "drawable-port-mdpi": (320, 480),
    "drawable-port-xhdpi": (720, 1280), "drawable-port-xxhdpi": (960, 1600),
    "drawable-port-xxxhdpi": (1280, 1920),
}.items():
    splash(ROOT / f"android/app/src/main/res/{folder}/splash.png", *dim)

ios_icon = ROOT / "ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png"
ios_icon.parent.mkdir(parents=True, exist_ok=True)
SRC.resize((1024, 1024)).convert("RGB").save(ios_icon)
for name in ("splash-2732x2732.png", "splash-2732x2732-1.png", "splash-2732x2732-2.png"):
    splash(ROOT / f"ios/App/App/Assets.xcassets/Splash.imageset/{name}", 2732, 2732)

print("Iconos y splash móviles Zoovio generados.")
