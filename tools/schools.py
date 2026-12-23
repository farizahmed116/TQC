#!/usr/bin/env python3
"""Run after every change to index.html or version.json: copies them into each other school's folder.
The folder keeps its own config.js, logo, icons and manifest; all code is shared from the root."""
import json, pathlib, re, shutil
root = pathlib.Path(__file__).resolve().parent.parent
OWN = ("config.js", "logo.png", "icon-192.png", "icon-512.png", "manifest.json")
for school in ("furqan",):
    d = root / school
    colors = dict(re.findall(r'(navy|brand|accent): "(#[0-9a-f]{6})"', (d / "config.js").read_text(encoding="utf-8")))
    name = json.loads((d / "manifest.json").read_text(encoding="utf-8"))["short_name"]
    def path(m):
        attr, file = m.group(1), m.group(2)
        return f'{attr}="{file if file.split("?")[0] in OWN else "../" + file}"'
    html = (root / "index.html").read_text(encoding="utf-8")
    html = re.sub(r'(src|href)="(?!https?:)([^"]+)"', path, html)
    html = html.replace("<title>TQC</title>", f"<title>{name}</title>").replace('alt="TQC Institute"', f'alt="{name}"')
    html = html.replace('content="#333436"', f'content="{colors["navy"]}"')
    html = re.sub(r'<link rel="preconnect" href="https://\w+\.supabase\.co" crossorigin>\n', "", html)
    html = re.sub(r'config\.js\?v=[\d.]+', "config.js?v=" + json.loads((root / "version.json").read_text())["version"], html)
    style = ":root{" + ";".join(f"--{k}:{v}" for k, v in colors.items()) + "}header .logo{max-height:230px;width:auto;max-width:70vw}.brand .logo{max-height:150px;object-fit:contain}"
    html = html.replace("</head>", f"<style>{style}</style>\n</head>")
    (d / "index.html").write_text(html, encoding="utf-8")
    shutil.copy(root / "version.json", d / "version.json")
