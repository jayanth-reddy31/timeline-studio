#!/usr/bin/env python3
"""Pull portfolio media referenced in the Jayanth S Notion page and emit scripts/data.js.

Usage: python tools/fetch_media.py   (run from the website root)
"""

import html
import io
import json
import re
import sys
import urllib.parse
import urllib.request
from pathlib import Path
from PIL import Image, ImageChops

ROOT = Path(__file__).resolve().parent.parent
NOTION_HOST = "https://catnip-lobe-1e8.notion.site"
PAGE_ID = "35424224-e70b-8051-899c-f4d1752977c6"
UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/124 Safari/537.36"
MAX_BITRATE = 2_200_000

POSTERS = {
    "winter-sale": ("Winter Clearance", "Treevenii · Indian fashion"),
    "clearance-sale": ("Sunday Clearance, Upto 70%", "Treevenii · Indian fashion"),
    "frame-31": ("The Sale Edit", "Stylfort · Apparel campaign"),
    "frame-116": ("Vacation Mood", "Stylfort · Editorial collage"),
    "frame-144": ("Dear World, a Postcard", "Stylfort · Editorial layout"),
    "linked-post-1": ("Battery Low?", "EVORA · Social creative"),
    "linked-post-3": ("EVORA vs Others", "EVORA · Comparison post"),
    "linked-post-5": ("Fuel Your EV", "EVORA · Pricing launch"),
    "linked-post-6": ("412% Growth", "EVORA · Impact metric"),
    "linked-post": ("Call EVORA", "EVORA · Brand awareness"),
    "motheerday": ("Happy Mother's Day", "Stylfort · Festive offer"),
    "new-year": ("Happy 2026", "EVORA · Festive greeting"),
    "qr-code": ("Scan & Follow", "Treevenii · Growth creative"),
    "red-co-odset": ("Rosé Radiance Co-ord", "Stylfort · Product creative"),
    "sunday-offer": ("Sunday Sale", "Treevenii · Weekend offer"),
}

# Curated display titles; keyed by tweet id or Instagram shortcode.
TITLES = {
    "2097001967734366288": "Airbnb for AI Energy",
    "2028870988386214191": "The Standard for EV Charging",
    "2048665954318536792": "Demand Drives Capital",
    "2039737847545209042": "Unreliable Grids Are the Past",
    "2041073620399669543": "Touchdown Malaysia",
    "2040473345574256774": "The First Mobile DePIN Layer",
    "2034238449268699136": "Charge the Evora Way",
    "2047337199171973293": "Chargers That Ghost You",
    "2044436235918479717": "Frontier Hackathon Lock-in",
    "2041387996784783537": "Charge Charge Charge",
    "2118339728810672491": "Abundant Energy, Scarce Compute",
    "2090514450139009270": "Rise With It. Just Float.",
    "2125297299329036746": "On-Chain Payment History",
    "2112385955277812189": "Credit Runs on New Rules",
    "2097330887130235234": "Credit Reputation on Solana",
    "DXohvUUxB9z": "Discover the New Ways",
    "DXWoYpXCg2B": "The Struggle Is Real",
    "DXPECPLk7lR": "Founder Rapid Fire",
    "DWk8z4FCp3x": "Call. Charge. Go.",
    "DWbslnSkn5g": "Don't Panic, Call Evora",
    "DVnQqw2E8EY": "Comment \u201cEvora\u201d",
    "DVEddyIkhQh": "Book in Seconds",
    "DUFPYXAkt81": "Evora \u00d7 Optimotion",
    "DT5Mmw0EnBE": "Hey Hyderabad",
    "DZPqCv0qTkA": "One Charge at a Time",
    "DXO3shUDH28": "Paradise Wellness",
    "DVsZ6OREZn3": "Super Bikes. Super Vibe.",
    "DU4zjtVkaaF": "Luxury in Every Detail",
    "DUqGJfXkd_n": "Wrapped in Intention",
    "DUglWi_E_kG": "A Night of Gratitude",
    "DS731LpgeRs": "Welcoming 2026",
    "DRwxJjiEXyM": "Friday Pizza Day",
    "DQ4GXl2kbWC": "Flavours of India",
    "DP3lblTkS00": "Diwali, the Cara Way",
    "DPWWhrtkaQY": "A Pop of Elegance",
    "DNgGfRyB16X": "Desi Girl Fantasy",
    "DXrb_nsDA-B": "HYROX Days",
    "DZKcnMjMk3_": "Vision to Value",
    "DYzT0c_uhQH": "Crispy. Spicy. Tangy.",
    "DWlErzTERb_": "The PS5 Price Hike",
    "DXE3-oRkZ0P": "Gamers Pick Favourites",
    "DPTEAKeEYCK": "Day 1/69: Fantastic Games",
    "DPeILJFEZH1": "GTA 6 Is Coming",
    "DSsWHyugbjo": "A Christmas Surprise",
    "DY-A-1kqRPy": "Xbox's Right Moves",
    "DYKFnTvR_9J": "NVIDIA GFN Launch Night",
    "DhXZ99jwcy0": "Christmas Gujraj Feast",
    "DhGNm0wBJF1": "Dal Baati Churma",
    "DhAxJINhqjI": "Homestyle Weekend Thali",
    "DfQKmG2tXVt": "Fresh Pre-Order Boxes",
    "DeZm5oRtyUc": "Fresh Vegetarian Kitchen",
}

MOTION = {
    "2097001967734366288", "2028870988386214191", "2048665954318536792",
    "2039737847545209042", "2040473345574256774", "2090514450139009270",
    "2118339728810672491", "2125297299329036746", "2112385955277812189",
    "2097330887130235234", "DXohvUUxB9z", "DWk8z4FCp3x", "DUFPYXAkt81",
    "DZPqCv0qTkA",
}

CLIENTS = {
    "Priya": "Priya \u00b7 Creator",
    "Cara": "Priya \u00b7 Creator",
    "R3spawn Here": "R3spawn \u00b7 Gaming",
    "Gaurav": "R3spawn \u00b7 Gaming",
    "Evora": "EVORA",
    "EVORA": "EVORA",
    "Superteam Malaysia": "EVORA",
    "Float Finance": "Float Finance",
    "Float": "Float Finance",
    "GujRaj": "Gujraj \u00b7 Indian Cuisine",
    "Gujraj": "Gujraj \u00b7 Indian Cuisine",
}


def tags(key, base):
    return [base, "editing"] if key in MOTION and base != "editing" else [base]


def get(url, data=None, headers=None):
    req = urllib.request.Request(url, data=data, headers={"user-agent": UA, **(headers or {})})
    with urllib.request.urlopen(req, timeout=60) as r:
        return r.read()


def download(url, dest):
    dest.parent.mkdir(parents=True, exist_ok=True)
    if dest.exists() and dest.stat().st_size > 0:
        return True
    try:
        dest.write_bytes(get(url))
        return True
    except Exception as exc:  # noqa: BLE001
        print(f"  ! {dest.name}: {exc}", file=sys.stderr)
        return False


def aspect(path):
    with Image.open(path) as im:
        w, h = im.size
    return f"{w} / {h}"


def save_resized_jpg(raw_bytes, dest, size, quality=80, trim=False):
    dest.parent.mkdir(parents=True, exist_ok=True)
    im = Image.open(io.BytesIO(raw_bytes)).convert("RGB")
    if trim:
        bg = Image.new("RGB", im.size, (0, 0, 0))
        diff = ImageChops.difference(im, bg)
        diff = ImageChops.add(diff, diff, 2.0, -16)
        bbox = diff.getbbox()
        if bbox:
            im = im.crop(bbox)
    im.thumbnail((size, size), Image.Resampling.LANCZOS)
    im.save(dest, "JPEG", quality=quality, optimize=True)


def load_notion_blocks():
    body = json.dumps({
        "page": {"id": PAGE_ID}, "limit": 200, "cursor": {"stack": []},
        "chunkNumber": 0, "verticalColumns": False,
    }).encode()
    raw = get(f"{NOTION_HOST}/api/v3/loadCachedPageChunk", body, {"content-type": "application/json"})
    blocks = json.loads(raw)["recordMap"]["block"]
    page = blocks[PAGE_ID]["value"]
    page = page.get("value", page)
    ordered = list(page.get("content", []))
    ordered += [k for k in blocks if k not in ordered]
    for bid in ordered:
        v = blocks.get(bid, {}).get("value", {})
        yield v.get("value", v)


def slug(name):
    return re.sub(r"[^a-z0-9]+", "-", Path(name).stem.lower()).strip("-")


def fetch_notion_images():
    for b in load_notion_blocks():
        if b.get("type") != "image":
            continue
        props = b["properties"]
        title = props["title"][0][0]
        src = props["source"][0][0]
        url = (f"{NOTION_HOST}/image/{urllib.parse.quote(src, safe='')}"
               f"?table=block&id={b['id']}&spaceId={b.get('space_id', '')}&width=2000&cache=v2")
        name, low = slug(title), title.lower()
        if "logo" in low or "brand" in low:
            download(url, ROOT / "assets/images/brand" / f"{name}.png")
            continue
        folder = "references" if "reference" in low else "posters"
        full = ROOT / "assets/images" / folder / f"{name}.jpg"
        if full.exists():
            continue
        try:
            raw = get(url)
        except Exception as exc:  # noqa: BLE001
            print(f"  ! {name}: {exc}", file=sys.stderr)
            continue
        save_resized_jpg(raw, full, 1800, quality=84)
        if folder == "posters":
            thumb = ROOT / "assets/images/posters/thumbs" / f"{name}.jpg"
            save_resized_jpg(raw, thumb, 700, quality=78)


def collect_links():
    x_links, ig_links, owner = [], [], None
    seen_ig = set()
    for b in load_notion_blocks():
        props = b.get("properties", {})
        title = props.get("title")
        if b.get("type") == "text" and title:
            text = "".join(seg[0] for seg in title).strip().rstrip(":")
            if text and len(text) < 35 and "http" not in text:
                owner = text.split()[0].rstrip(":")
        blob = json.dumps(props)
        for m in re.finditer(r"https://x\.com/(\w+)/status/(\d+)", blob):
            if m.group(2) not in [x["id"] for x in x_links]:
                x_links.append({"user": m.group(1), "id": m.group(2)})
        for m in re.finditer(r"https://www\.instagram\.com/(reel|p)/([\w-]+)", blob):
            kind, code = m.group(1), m.group(2)
            if code not in seen_ig:
                seen_ig.add(code)
                ig_links.append({"kind": kind, "code": code, "title": "", "owner": owner})
    return x_links, ig_links


def fetch_x(item):
    url = f"https://api.fxtwitter.com/{item['user']}/status/{item['id']}"
    try:
        d = json.loads(get(url))
    except Exception as exc:  # noqa: BLE001
        print(f"  ! tweet {item['id']}: {exc}", file=sys.stderr)
        return None
    tweet = d.get("tweet", {})
    vids = tweet.get("media", {}).get("videos", [])
    if not vids:
        return None
    v = vids[0]
    variants = [f for f in v.get("variants", []) if f.get("content_type") == "video/mp4"]
    if not variants:
        return None
    best = max((f for f in variants if f.get("bitrate", 0) <= MAX_BITRATE), key=lambda f: f.get("bitrate", 0), default=variants[0])
    m = re.search(r"/(\d+)x(\d+)/", best["url"])
    w, h = (int(m.group(1)), int(m.group(2))) if m else (v.get("width", 1280), v.get("height", 720))
    stem = f"x-{item['id']}"
    video = ROOT / "assets/videos" / f"{stem}.mp4"
    thumb = ROOT / "assets/images/thumbs" / f"{stem}.jpg"
    if not download(best["url"], video):
        return None
    if not thumb.exists():
        save_resized_jpg(get(v["thumbnail_url"]), thumb, 900, quality=82)
    text = re.sub(r"https://t\.co/\S+", "", html.unescape(tweet.get("text", ""))).strip()
    author = tweet.get("author", {}).get("name", item["user"])
    return {
        "id": stem,
        "kind": "video",
        "tags": tags(item["id"], "editing"),
        "title": TITLES.get(item["id"]) or text.split("\n")[0][:60] or "Untitled cut",
        "client": CLIENTS.get(author, author),
        "orientation": "portrait" if h > w else "landscape",
        "ar": f"{w} / {h}",
        "thumb": f"assets/images/thumbs/{stem}.jpg",
        "src": f"assets/videos/{stem}.mp4",
        "link": f"https://x.com/{item['user']}/status/{item['id']}",
    }


def fetch_ig(item):
    code = item["code"]
    ig_kind = item["kind"]
    page = get(f"https://www.instagram.com/{ig_kind}/{code}/", headers={"user-agent": "facebookexternalhit/1.1"}).decode("utf-8", "ignore")
    cover = re.search(r'<meta property="og:image" content="([^"]+)"', page)
    og_title = re.search(r'<meta property="og:title" content="([^"]+)"', page)
    title_str = html.unescape(og_title.group(1)) if og_title else item["title"]
    raw = re.sub(r"^.*? on Instagram:\s*", "", title_str).strip(' "“”')
    short_title = re.split(r"[.!?\n#@{]|\s{2,}", raw)[0].strip() or "Reel"
    client_m = re.match(r"^(.*?) on Instagram", title_str)
    client_raw = client_m.group(1).split("|")[0].strip() if client_m else (item["owner"] or "Instagram")
    client = CLIENTS.get(client_raw, client_raw)

    if ig_kind == "p":
        stem = f"gujraj-{code}" if "gujraj" in client.lower() else f"igpost-{code}"
        full = ROOT / "assets/images/posters" / f"{stem}.jpg"
        thumb = ROOT / "assets/images/posters/thumbs" / f"{stem}.jpg"
        if not thumb.exists() and cover:
            raw_bytes = get(html.unescape(cover.group(1)))
            save_resized_jpg(raw_bytes, full, 1400, quality=85)
            save_resized_jpg(raw_bytes, thumb, 700, quality=80)
        if not thumb.exists():
            return None
        return {
            "id": f"poster-{stem}",
            "kind": "poster",
            "tags": ["posters"],
            "title": TITLES.get(code) or short_title[:60],
            "client": client,
            "ar": aspect(thumb),
            "thumb": f"assets/images/posters/thumbs/{stem}.jpg",
            "src": f"assets/images/posters/{stem}.jpg",
            "link": f"https://www.instagram.com/p/{code}/",
        }

    stem = f"ig-{code}"
    thumb = ROOT / "assets/images/thumbs" / f"{stem}.jpg"
    if not thumb.exists():
        if not cover:
            return None
        save_resized_jpg(get(html.unescape(cover.group(1))), thumb, 720, quality=80, trim=True)
    return {
        "id": stem,
        "kind": "reel",
        "tags": tags(code, "shorts"),
        "title": TITLES.get(code) or short_title[:60],
        "client": client,
        "orientation": "portrait",
        "ar": aspect(thumb),
        "thumb": f"assets/images/thumbs/{stem}.jpg",
        "embed": f"https://www.instagram.com/reel/{code}/embed/",
        "link": f"https://www.instagram.com/reel/{code}/",
    }


def invitations():
    items = [
        ("invitation-1", "Lotus Arch Wedding Invite", "TimeLine · Wedding Invitation"),
        ("invitation-2", "Save The Date Illustrated Invite", "TimeLine · Wedding Invitation"),
        ("invitation-3", "Temple Heritage Wedding Invite", "TimeLine · Wedding Invitation"),
        ("invitation-4", "Royal Palace Peacock Invite", "TimeLine · Wedding Invitation"),
    ]
    out = []
    for stem, title, client in items:
        vid = ROOT / f"assets/videos/{stem}.mp4"
        thumb = ROOT / f"assets/images/thumbs/{stem}.jpg"
        if vid.exists() and thumb.exists():
            out.append({
                "id": stem,
                "kind": "video",
                "tags": ["editing", "shorts"],
                "title": title,
                "client": client,
                "orientation": "portrait",
                "ar": aspect(thumb),
                "thumb": f"assets/images/thumbs/{stem}.jpg",
                "src": f"assets/videos/{stem}.mp4",
            })
    return out


def posters():
    out = []
    for stem, (title, client) in POSTERS.items():
        if (ROOT / f"assets/images/posters/{stem}.jpg").exists():
            out.append({
                "id": f"poster-{stem}",
                "kind": "poster",
                "tags": ["posters"],
                "title": title,
                "client": client,
                "ar": aspect(ROOT / f"assets/images/posters/thumbs/{stem}.jpg"),
                "thumb": f"assets/images/posters/thumbs/{stem}.jpg",
                "src": f"assets/images/posters/{stem}.jpg",
            })
    return out


def main():
    fetch_notion_images()
    x_links, ig_links = collect_links()
    print(f"Found {len(x_links)} X posts and {len(ig_links)} Instagram items")
    vids, reels, ig_posters = [], [], []
    for item in x_links:
        if (w := fetch_x(item)):
            vids.append(w)
    for item in ig_links:
        try:
            if (w := fetch_ig(item)):
                (reels if w["kind"] == "reel" else ig_posters).append(w)
        except Exception as exc:  # noqa: BLE001
            print(f"  ! ig {item['code']}: {exc}", file=sys.stderr)
    invs = invitations()
    merged_vids = []
    v_idx = 0
    for inv in invs:
        if v_idx < len(vids):
            merged_vids.append(vids[v_idx])
            v_idx += 1
        merged_vids.append(inv)
    merged_vids.extend(vids[v_idx:])
    works = merged_vids + reels + posters() + ig_posters
    out = ROOT / "scripts/data.js"
    out.write_text("/* Generated by tools/fetch_media.py */\nwindow.TL_WORKS = " + json.dumps(works, indent=2, ensure_ascii=False) + ";\n", encoding="utf-8")
    print(f"Wrote {len(works)} works to {out.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
