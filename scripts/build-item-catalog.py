"""Builds assets/data/item_catalog.json from the Electron app's item database.

usage: python3 -I scripts/build-item-catalog.py <pegleg-items.json>
Each entry is "template id" -> "Name|Rarity|objective count"; empty parts are left blank.
"""
import json, os, sys

KINDS = {"hero", "worker", "defender", "quest", "cardpack", "gadget", "teamperk",
         "accountresource", "ingredient", "schematic", "trap", "ammo", "ability", "alteration"}
records = json.load(open(sys.argv[1], encoding="utf-8"))["records"]
out = {}
for key, rec in sorted(records.items()):
    if key.split(":")[0] not in KINDS or not rec.get("name"):
        continue
    name = rec["name"].replace("|", "/").strip()
    if name.startswith("(Hidden)"):
        name = "(Hidden)"
    count = sum(o.get("count") or 0 for o in rec.get("objectives") or [])
    out[key.lower()] = f"{name}|{rec.get('rarity') or ''}|{count or ''}"
path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "assets", "data", "item_catalog.json")
with open(path, "w", encoding="utf-8") as f:
    json.dump(out, f, ensure_ascii=False, separators=(",", ":"), indent=0)
print(len(out), "items", os.path.getsize(path) // 1024, "KiB")
