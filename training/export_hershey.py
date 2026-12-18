"""Export Hershey stroke data used by the demo writer and the line benchmark (data/hershey.json)."""
import json
from HersheyFonts import HersheyFonts
chars = "0123456789xy+-=()/"
out = {}
for f in ['futural', 'futuram', 'cursive', 'scripts', 'scriptc', 'rowmans', 'timesi', 'timesr']:
    h = HersheyFonts(); h.load_default_font(f); h.normalize_rendering(100)
    out[f] = {ch: [[[round(x, 2), round(-y, 2)] for x, y in s] for s in h.strokes_for_text(ch)] for ch in chars}
json.dump(out, open('hershey_strokes.json', 'w'))
