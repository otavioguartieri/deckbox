"""Adds one catalog caption to every interface language, right after a sibling caption that is already translated.

    python tools/dev/add-caption.py "New caption" "Existing sibling caption" translations.json

translations.json maps each language code to its text: {"pt-BR": "...", "de": "...", ...}. The sibling decides the
place: it sits in the right dictionary of every language (i18n.js and locale-*.js), so the new line lands there too.
Refuses to write anything unless all languages are covered exactly once.
"""
import glob, json, re, sys
from pathlib import Path

key, sibling, source = sys.argv[1:4]
texts = json.loads(Path(source).read_text(encoding='utf-8'))
www = Path(__file__).resolve().parents[2] / 'android/app/src/main/assets/www'
changes, seen = {}, set()

def escape(text, quote):
    return text.replace('\\', '\\\\').replace(quote, '\\' + quote)


def written(line):
    return any(line.lstrip().startswith(q + escape(key, q) + q) for q in '\'"')


for file in [www / 'i18n.js'] + sorted(Path(p) for p in glob.glob(str(www / 'locale-*.js'))):
    raw = file.read_bytes().decode('utf-8')
    nl = '\r\n' if '\r\n' in raw else '\n'
    lines = raw.split(nl)
    if any(written(l) for l in lines):
        sys.exit(f'{file.name}: "{key}" already exists')
    i = 0
    while i < len(lines):
        if not any(lines[i].lstrip().startswith(q + escape(sibling, q) + q) for q in '\'"'):
            i += 1
            continue
        lang = next((m.group(1) for j in range(i, -1, -1)
                     if (m := re.match(r"""^\s*['"]?([a-zA-Z]{2}(?:-[A-Za-z]+)?)['"]?\s*:\s*\{\s*$""", lines[j]))), None)
        if lang not in texts or lang in seen:
            sys.exit(f'{file.name}: unexpected or repeated language {lang}')
        quote = lines[i].strip()[0]
        indent = lines[i][:len(lines[i]) - len(lines[i].lstrip())]
        lines.insert(i + 1, f'{indent}{quote}{escape(key, quote)}{quote}: {quote}{escape(texts[lang], quote)}{quote},')
        seen.add(lang)
        i += 2
    changes[file] = nl.join(lines)
if seen != set(texts):
    sys.exit(f'sibling not found for: {sorted(set(texts) - seen)}')
for file, text in changes.items():
    file.write_bytes(text.encode('utf-8'))
print(f'added to {len(seen)} languages')
