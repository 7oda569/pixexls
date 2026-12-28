#!/usr/bin/env python3
"""Copy the pure engines the HTTP API runs into the Edge Function folder.

The browser and the server must run the same measurement code, so the server keeps generated
copies. Edit the originals in js/engines/, then run:  python3 tools/sync-api-engines.py
"""
import pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
SOURCES = [
    'js/engines/design-analysis.js',
    'js/engines/design-diagnosis.js',
    'js/engines/layout-intelligence.js',
]
OUT = ROOT / 'supabase/functions/pixexls-api/engines'

def main():
    OUT.mkdir(parents=True, exist_ok=True)
    for rel in SOURCES:
        src = ROOT / rel
        text = src.read_text(encoding='utf-8')
        header = (f"// GENERATED COPY of {rel} — synced by tools/sync-api-engines.py so the Edge Function can run\n"
                  f"// the same engine the browser runs. Edit the original, then re-run the sync.\n")
        (OUT / src.name).write_text(header + text, encoding='utf-8')
        print('synced', rel)

if __name__ == '__main__':
    main()
