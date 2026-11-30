"""GitHub Issue（釣果報告／お知らせのフォーム）を data/*.json に追加する。"""
import json, os, re, sys, datetime, urllib.request, io

TITLE = os.environ.get("ISSUE_TITLE", "")
BODY = os.environ.get("ISSUE_BODY", "") or ""
NUM = os.environ.get("ISSUE_NUMBER", "0")
CREATED = os.environ.get("ISSUE_CREATED", "")
TOKEN = os.environ.get("GH_TOKEN", "")
JST = datetime.timezone(datetime.timedelta(hours=9))


def sections(body):
    """'### 見出し\n\n値' 形式を辞書にする。"""
    out, cur, buf = {}, None, []
    for line in body.replace("\r\n", "\n").split("\n"):
        m = re.match(r"^###\s+(.+?)\s*$", line)
        if m:
            if cur is not None:
                out[cur] = "\n".join(buf).strip()
            cur, buf = m.group(1), []
        else:
            buf.append(line)
    if cur is not None:
        out[cur] = "\n".join(buf).strip()
    return {k: ("" if v == "_No response_" else v) for k, v in out.items()}


def today():
    try:
        return datetime.datetime.fromisoformat(CREATED.replace("Z", "+00:00")).astimezone(JST).date()
    except Exception:
        return datetime.datetime.now(JST).date()


def parse_date(s):
    t = today()
    s = (s or "").strip().translate(str.maketrans("０１２３４５６７８９／－", "0123456789/-"))
    m = re.search(r"(\d{4})[-/.年](\d{1,2})[-/.月](\d{1,2})", s)
    if m:
        y, mo, d = map(int, m.groups())
    else:
        m = re.search(r"(\d{1,2})[-/.月](\d{1,2})", s)
        if not m:
            return t.isoformat()
        mo, d = map(int, m.groups())
        y = t.year if (mo, d) <= (t.month, t.day) or mo - t.month < 6 else t.year - 1
    try:
        return datetime.date(y, mo, d).isoformat()
    except ValueError:
        return t.isoformat()


def clean(s, limit=2000):
    s = re.sub(r"!\[[^\]]*\]\([^)]*\)|<img[^>]*>", "", s or "")
    return s.strip()[:limit]


def image_urls(text):
    urls = re.findall(r"!\[[^\]]*\]\((https://[^)\s]+)\)", text or "")
    urls += re.findall(r"<img[^>]+src=\"(https://[^\"]+)\"", text or "")
    return [u for u in urls if re.match(r"https://(github\.com/user-attachments/|user-images\.githubusercontent\.com/|private-user-images\.githubusercontent\.com/)", u)]


def download(url):
    for headers in ({}, {"Authorization": f"Bearer {TOKEN}"}):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "ikkyumaru-site", **headers})
            with urllib.request.urlopen(req, timeout=60) as r:
                data = r.read(25 * 1024 * 1024 + 1)
                if len(data) > 25 * 1024 * 1024:
                    return None
                return data
        except Exception as e:
            print("download failed", url, e, file=sys.stderr)
    return None


def save_photo(url, date):
    data = download(url)
    if not data:
        return ""
    from PIL import Image, ImageOps
    try:
        im = Image.open(io.BytesIO(data))
        im = ImageOps.exif_transpose(im).convert("RGB")
    except Exception as e:
        print("not an image", e, file=sys.stderr)
        return ""
    im.thumbnail((1600, 1600))
    os.makedirs("assets/uploads", exist_ok=True)
    name = f"assets/uploads/{date.replace('-', '')}-issue{NUM}.jpg"
    im.save(name, "JPEG", quality=82, optimize=True)
    return "/" + name


def load(path):
    try:
        with open(path, encoding="utf-8") as f:
            data = json.load(f)
        return data if isinstance(data, list) else []
    except Exception:
        return []


def dump(path, data):
    with open(path, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)
        f.write("\n")


def output(summary):
    with open(os.environ.get("GITHUB_OUTPUT", os.devnull), "a", encoding="utf-8") as f:
        f.write("summary=" + summary.replace("\n", " ")[:200] + "\n")


s = sections(BODY)
if TITLE.startswith("【釣果】"):
    boat = s.get("船", "")
    if boat not in ("1号船", "3号船", "5号船", "渡船"):
        sys.exit("船の選択が正しくありません")
    date = parse_date(s.get("日付", ""))
    urls = image_urls(s.get("写真", "")) or image_urls(BODY)
    entry = {
        "date": date,
        "boat": boat,
        "method": clean(s.get("釣り物・釣り方", ""), 100),
        "catch": clean(s.get("釣果", ""), 1000),
        "photo": save_photo(urls[0], date) if urls else "",
        "comment": clean(s.get("ひとこと（任意）", ""), 1000),
    }
    if not entry["method"] or not entry["catch"]:
        sys.exit("釣り物・釣果が空欄です")
    data = load("data/reports.json")
    data.insert(0, entry)
    dump("data/reports.json", data)
    output(f"{date} {boat} {entry['method']}" + ("（写真あり）" if entry["photo"] else ""))
elif TITLE.startswith("【お知らせ】"):
    title = clean(s.get("タイトル", ""), 100)
    if not title:
        sys.exit("タイトルが空欄です")
    link = s.get("リンク先URL（任意）", "").strip()
    if link and not re.match(r"^(https?://\S+|[A-Za-z0-9][A-Za-z0-9._/-]*(#[A-Za-z0-9_-]+)?)$", link):
        link = ""
    entry = {
        "title": title,
        "date": parse_date(s.get("日付", "")),
        "category": s.get("カテゴリ", "お知らせ") or "お知らせ",
        "pinned": "[x]" in s.get("固定", "").lower(),
        "body": clean(s.get("本文（任意）", ""), 3000),
        "link": link,
    }
    data = load("data/news.json")
    data.insert(0, entry)
    dump("data/news.json", data)
    output(f"{entry['date']} {title}")
else:
    sys.exit("対象外のIssueです")
