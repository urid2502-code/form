# Side-by-side images: reference crop | real screenshot (390 px, dark). Needs Pillow (pip install pillow).
# Usage: python scripts/compare-refs.py   (after npm run qa:screens)
import json
import os

from PIL import Image, ImageDraw

ROOT = "design"
manifest = json.load(open(f"{ROOT}/references/manifest.json", encoding="utf-8"))
os.makedirs(f"{ROOT}/comparisons", exist_ok=True)
H = 900
for item in manifest["screens"]:
    for lang in ("en", "he"):
        shot = f"{ROOT}/screenshots/{lang}-dark-390-{item['route_screen']}.png"
        if not os.path.exists(shot):
            continue
        s = Image.open(shot).convert("RGB")
        s = s.crop((0, 0, s.width, min(s.height, int(s.width * 844 / 390))))
        s = s.resize((int(s.width * H / s.height), H))
        r = Image.open(f"{ROOT}/references/{item['crop']}").convert("RGB")
        r = r.resize((int(r.width * H / r.height), H))
        canvas = Image.new("RGB", (r.width + s.width + 60, H + 50), (12, 12, 12))
        canvas.paste(r, (20, 40))
        canvas.paste(s, (r.width + 40, 40))
        d = ImageDraw.Draw(canvas)
        d.text((20, 12), f"reference {item['crop']}", fill=(163, 163, 163))
        d.text((r.width + 40, 12), f"app {lang} 390px dark", fill=(163, 163, 163))
        canvas.save(f"{ROOT}/comparisons/{item['route_screen']}-{lang}.png")
print("done")
