#!/usr/bin/env bash
# Bundle the static site into one Cloudflare Worker and upload it.
# Needs CF_ACCOUNT_ID and an API token (CF_API_TOKEN) with Workers Scripts: Edit.
set -euo pipefail
cd "$(dirname "$0")/.."
python3 - <<'PY'
import json
files = {"/index.html": ("index.html", "text/html; charset=utf-8"), "/css/style.css": ("css/style.css", "text/css; charset=utf-8"), "/manifest.webmanifest": ("manifest.webmanifest", "application/manifest+json"), "/sw.js": ("sw.js", "application/javascript; charset=utf-8")}
for f in ["cards", "engine", "ai", "ui"]:
    files[f"/js/{f}.js"] = (f"js/{f}.js", "application/javascript; charset=utf-8")
m = {k: [open(p).read(), t] for k, (p, t) in files.items()}
import base64, glob
for p in sorted(glob.glob("img/**/*.webp", recursive=True) + glob.glob("img/**/*.png", recursive=True)):
    m["/" + p] = [base64.b64encode(open(p, "rb").read()).decode(), "image/png" if p.endswith(".png") else "image/webp", 1]
open("/tmp/bg27-worker.js", "w").write("const F = " + json.dumps(m) + """;
export default {
  async fetch(req) {
    let p = new URL(req.url).pathname;
    if (p === "/" || p === "") p = "/index.html";
    const f = F[p];
    if (!f) return new Response("Not found", { status: 404 });
    const body = f[2] ? Uint8Array.from(atob(f[0]), (c) => c.charCodeAt(0)) : f[0];
    return new Response(body, { headers: { "content-type": f[1], "cache-control": "public, max-age=300" } });
  },
};
""")
PY
API="https://api.cloudflare.com/client/v4/accounts/${CF_ACCOUNT_ID}/workers/scripts/bg27-property-wars"
curl -fsS -X PUT "$API" -H "Authorization: Bearer ${CF_API_TOKEN:-}" \
  -F 'metadata={"main_module":"worker.js","compatibility_date":"2024-11-01"};type=application/json' \
  -F "worker.js=@/tmp/bg27-worker.js;filename=worker.js;type=application/javascript+module" >/dev/null
curl -fsS -X POST "$API/subdomain" -H "Authorization: Bearer ${CF_API_TOKEN:-}" -H 'content-type: application/json' -d '{"enabled":true}' >/dev/null
echo "Deployed: https://bg27-property-wars.fc27-fpl.workers.dev"
