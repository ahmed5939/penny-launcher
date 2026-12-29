"""Builds the item names, artwork index and power tables from the Electron app's item database.

usage: python3 -I scripts/build-item-catalog.py <pegleg-items.json> [Hero.json Schematic.json ...]
Each entry is "template id" -> "Name|Rarity|objective count"; empty parts are left blank.
"""
import json, os, sys
from pathlib import PureWindowsPath

KINDS = {"hero", "worker", "workerportrait", "worlditem", "weapon", "defender", "quest", "cardpack", "gadget", "teamperk",
         "accountresource", "ingredient", "schematic", "trap", "ammo", "ability", "alteration"}
with open(sys.argv[1], encoding="utf-8") as f:
    database = json.load(f)
records = database["records"]
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "assets", "data")
with open(os.path.join(root, "world_inventory", "weapon-display.json"), encoding="utf-8") as f:
    records.update(json.load(f))
ratings = {f"{kind}/{tier}".lower(): row
           for kind, table in database["ratings"].items()
           for tier, row in table["Tiers"].items()}
with open(os.path.join(root, "item_ratings.json"), "w", encoding="utf-8") as f:
    json.dump(ratings, f, separators=(",", ":"), indent=0)
# The Electron cache excludes records without DisplayName. Official template ids
# can still point to valid portraits in the matching PegLeg NamedItems files.
images = {}
for source in sys.argv[2:]:
    with open(source, encoding="utf-8") as f:
        for key, item in json.load(f).items():
            key = key.lower()
            if key.partition(":")[0] not in KINDS or key in records:
                continue
            paths = item.get("ImagePaths") or {}
            path = paths.get("SmallPreview") or paths.get("LargePreview") or paths.get("Icon")
            if path:
                icon = PureWindowsPath(path).name
                if icon.endswith(".png") and icon != "GenericWorker.png":
                    images[key] = icon

out = {}
for key, rec in sorted(records.items()):
    if key.split(":")[0] not in KINDS or not rec.get("name"):
        continue
    icon = rec.get("image") or rec.get("largeImage")
    if icon and icon != "GenericWorker.png":
        images[key.lower()] = icon
    name = rec["name"].replace("|", "/").strip()
    if name.startswith("(Hidden)"):
        name = "(Hidden)"
    count = sum(o.get("count") or 0 for o in rec.get("objectives") or [])
    out[key.lower()] = f"{name}|{rec.get('rarity') or ''}|{count or ''}"
with open(os.path.join(root, "item_images.json"), "w", encoding="utf-8") as f:
    json.dump(dict(sorted(images.items())), f, ensure_ascii=False, separators=(",", ":"), indent=0)
path = os.path.join(root, "item_catalog.json")
with open(path, "w", encoding="utf-8") as f:
    json.dump(out, f, ensure_ascii=False, separators=(",", ":"), indent=0)
print(len(out), "items", os.path.getsize(path) // 1024, "KiB")
