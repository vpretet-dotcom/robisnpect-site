#!/usr/bin/env python3
"""Tell IndexNow (Bing and others) which sitemap URLs changed, AFTER a deployment.

  python3 .github/scripts/indexnow.py --since <commit deployed before>           # dry run (default): prints, sends nothing
  python3 .github/scripts/indexnow.py --since <commit deployed before> --send   # real submission

Changed URLs = the index.html files modified between <since> and HEAD that are listed in sitemap.xml.
The key is the <32 hex>.txt file at the site root (public by design); it is never printed.
This folder (.github) is not part of the published site.
"""
import argparse, glob, json, os, re, subprocess, sys, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
HOST = "robinspect-systems.com"
SITE = "https://" + HOST
ENDPOINT = "https://api.indexnow.org/indexnow"


def find_key():
    for f in glob.glob(os.path.join(ROOT, "*.txt")):
        name = os.path.basename(f)[:-4]
        if re.fullmatch(r"[0-9a-f]{32}", name) and open(f, encoding="utf-8").read().strip() == name:
            return name
    sys.exit("no IndexNow key file at the site root")


def changed_urls(since):
    files = subprocess.run(["git", "-C", ROOT, "diff", "--name-only", "--diff-filter=AMR", since, "HEAD"],
                           capture_output=True, text=True, check=True).stdout.split()
    sitemap = set(re.findall(r"<loc>\s*(.*?)\s*</loc>", open(os.path.join(ROOT, "sitemap.xml"), encoding="utf-8").read()))
    urls = {SITE + "/" + f[:-len("index.html")] for f in files if f == "index.html" or f.endswith("/index.html")}
    return sorted(urls & sitemap)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--since", required=True, help="commit that was online before this deployment")
    ap.add_argument("--send", action="store_true", help="really submit (default: dry run)")
    a = ap.parse_args()
    key, urls = find_key(), changed_urls(a.since)
    print("%d URL(s) changed since %s" % (len(urls), a.since))
    for u in urls:
        print("  " + u)
    if not urls:
        return
    if not a.send:
        print("DRY RUN: nothing sent to IndexNow (add --send after the deployment).")
        return
    location = "%s/%s.txt" % (SITE, key)
    try:
        online = urllib.request.urlopen(location, timeout=30).read().decode().strip()
    except OSError:
        online = ""
    if online != key:
        sys.exit("key file not online yet: deploy first, nothing sent")
    body = json.dumps({"host": HOST, "key": key, "keyLocation": location, "urlList": urls}).encode()
    req = urllib.request.Request(ENDPOINT, data=body, headers={"Content-Type": "application/json; charset=utf-8"})
    with urllib.request.urlopen(req, timeout=60) as r:
        print("IndexNow HTTP %s (200 or 202 = received)" % r.status)


if __name__ == "__main__":
    main()
