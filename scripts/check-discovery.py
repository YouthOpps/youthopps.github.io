"""Validate public discovery endpoints or the complete static build."""

import argparse
from collections import Counter, deque
from html.parser import HTMLParser
import json
from pathlib import Path
import re
from urllib.parse import urljoin, urlsplit
from urllib.request import build_opener, HTTPRedirectHandler, Request
from xml.etree import ElementTree

SITE = "https://youthopps.org"
NS = "{http://www.sitemaps.org/schemas/sitemap/0.9}"


def check(condition, message):
    if not condition:
        raise ValueError(message)


class _NoRedirect(HTTPRedirectHandler):
    """Require the canonical site response without visiting redirect targets."""

    def redirect_request(self, *args):
        return None


_OPENER = build_opener(_NoRedirect)


def get(url, media_type, method="GET"):
    check(url.startswith(SITE + "/"), "Unexpected discovery origin")
    request = Request(url, headers={"User-Agent": "YouthOppsDiscoMonitor/1.0"},
                      method=method)
    with _OPENER.open(request, timeout=20) as response:
        check(response.status == 200 and response.url == url, f"Unexpected response: {url}")
        check(response.headers.get_content_type() == media_type, f"Wrong media type: {url}")
        return response.read()


def sitemap(data, root, item):
    document = ElementTree.fromstring(data)
    check(document.tag == NS + root, f"Expected sitemap {root}")
    urls = [node.text for node in document.findall(f"{NS}{item}/{NS}loc")]
    check(len(urls) == len(document) == len(set(urls)) and 0 < len(urls) <= 50000,
          f"Invalid or duplicate sitemap locations: {root}")
    check(all(url and url.startswith(SITE + "/") for url in urls),
          "Sitemap contains a noncanonical host")
    return urls


class Page(HTMLParser):
    def __init__(self, html):
        super().__init__(convert_charrefs=True)
        self.links = set()
        self.canonical = None
        self.structured = []
        self.read_json = False
        self.feed(html)

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        href = attrs.get("href")
        if tag == "a" and href:
            self.links.add(href)
        if tag == "link" and attrs.get("rel") == "canonical":
            self.canonical = href
        if tag == "script" and attrs.get("type") == "application/ld+json":
            self.read_json = True

    def handle_data(self, data):
        if self.read_json:
            self.structured.append(json.loads(data))

    def handle_endtag(self, tag):
        if tag == "script":
            self.read_json = False

    def validate(self, url):
        check(self.canonical == url, f"Canonical mismatch: {url}")
        check(len(self.structured) == 1, f"Expected one JSON-LD graph: {url}")
        data = self.structured[0]
        check(data.get("@context") == "https://schema.org", f"Missing schema context: {url}")
        graph = data.get("@graph", [])
        types = {node.get("@type") for node in graph}
        check({"Organization", "WebSite"} <= types and
              types.intersection({"WebPage", "CollectionPage"}), f"Missing core schema: {url}")
        for node in graph:
            items = node.get("mainEntity", {}).get("itemListElement", [])
            for position, item in enumerate(items, 1):
                check(item.get("position") == position and
                      urlsplit(item["url"]).path in self.links, f"Inaccurate ItemList: {url}")


def discovery(read):
    robots = read("/robots.txt", "text/plain").decode()
    check(f"Sitemap: {SITE}/sitemap.xml" in robots.splitlines(), "Missing sitemap directive")
    llms = read("/llms.txt", "text/plain").decode()
    check(llms.startswith("# ") and f"{SITE}/opportunities/" in llms, "Invalid llms.txt")
    return sitemap(read("/sitemap.xml", "application/xml"), "sitemapindex", "sitemap")


class _PublisherPage(Page):
    """Read the status card and visible rows of a static publisher listing."""

    def __init__(self, html):
        self.collection = {}
        self.fields = {}
        self.rows = []
        self._field = None
        self._term = None
        super().__init__(html)

    def handle_starttag(self, tag, attrs):
        super().handle_starttag(tag, attrs)
        values = dict(attrs)
        classes = values.get("class", "").split()
        if "collection" in classes:
            self.collection = values
        if "row-title" in classes:
            self.rows.append(values["href"])
        if tag == "dt":
            self._field = "term"
        elif tag == "dd":
            self._field = self._term
        elif "source-status" in classes:
            self._field = "source-status"
        elif "collection-note" in classes:
            self._field = "collection-note"
        elif "result-count" in classes:
            self._field = "result-count"

    def handle_data(self, data):
        super().handle_data(data)
        if self._field == "term":
            self._term = data
        elif self._field:
            self.fields[self._field] = data

    def handle_endtag(self, tag):
        super().handle_endtag(tag)
        if tag in ("dt", "dd", "span", "strong", "p"):
            self._field = None


def _deadline_review(slug, row):
    """Mirror the website's calendar-year guard on validated source data."""
    deadline = row.get("deadline")
    return (slug == "opportunitydesk" and isinstance(deadline, str)
            and int(deadline[:4]) > 2100)


def _publisher(folder, children, routes):
    """Reconcile a live source with the two files from the website's pin."""
    slug = folder.name
    records = json.loads((folder / "data.json").read_bytes())
    meta = json.loads((folder / "metadata.json").read_bytes())
    check(meta.get("record_count", len(records)) == len(records),
          f"Incorrect pinned record count for {slug}")
    expected = {row["id"]: row for row in records}
    check(len(expected) == len(records), f"Duplicate pinned IDs for {slug}")
    review = {key for key, row in expected.items() if _deadline_review(slug, row)}
    browse = {key for key, row in expected.items()
              if row.get("kind") != "unknown" and key not in review}
    status = "Success" if meta["status"] == "success" else {
        "blocked": "Blocked", "failed": "Failed"}.get(meta.get("state"), "Fail")

    partial = meta["status"] == "fail" and meta.get("partial") is True
    if partial:
        status = f"{status} · Partial" if status in ("Blocked", "Failed") else "Partial"

    base = f"{SITE}/sources/publisher/{slug}/"
    check(base in routes, f"Publisher missing from page sitemap: {slug}")
    page = _PublisherPage(get(base, "text/html").decode())
    page.validate(base)
    if partial:
        note = page.fields.get("collection-note", "")
        check("processed verified updates" in note and
              "may retain earlier unexpired records" in note,
              f"Missing partial disclosure for {slug}")
    fields = {
        "Source identifier": slug, "source-status": status,
        "result-count": "1 result" if len(browse) == 1 else f"{len(browse)} results",
    }
    for key in ("last_attempt_at", "last_checked_at", "last_success_at"):
        value = (meta[key] or "Not provided") if key in meta else None
        fields[key.replace("_", " ")] = value
    if "partial" in meta:
        fields["partial"] = json.dumps(meta["partial"])
    error = meta.get("error")
    # publicMetadata can rewrite URLs, email addresses and credentials.
    if isinstance(error, str) and error.strip() and not re.search(
            r"https?://|[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}|"
            r"\b(?:bearer|basic)\s+[a-z0-9+/_.=-]+|"
            r"(?:password|passwd|secret|token|api[_-]?key|authorization|"
            r"cookie|credential)\s*[=:]", error, re.IGNORECASE):
        fields["error"] = error
    for field, value in fields.items():
        check(page.fields.get(field) == value, f"Stale {field} for {slug}")

    index = page.collection["data-index"]
    check(re.fullmatch(r"/assets/collection\.[a-f0-9]{16}\.json", index),
          f"Invalid publisher index for {slug}")
    items = json.loads(get(SITE + index, "application/json"))
    check(Counter(item["id"] for item in items) == Counter(browse),
          f"Search IDs differ for {slug}")
    for item in items:
        row = expected[item["id"]]
        prefix = f'{row["title"]} {row["summary"]} '
        check(item["source"] == slug and item["search"].startswith(prefix),
              f"Incorrect index content for {slug}/{row['id']}")

    links = {key: f"/opportunity/{key.lower()}/" for key in expected}
    check(all(links[key] in page.links for key in expected.keys() - browse),
          f"Missing indexed or under-review record for {slug}")
    for key in sorted(review):
        url = SITE + links[key]
        html = get(url, "text/html").decode()
        detail = Page(html)
        detail.validate(url)
        check("Deadline awaiting verification" in html and
              expected[key]["deadline"] not in html and
              expected[key]["url"] in detail.links,
              f"Unverified date or missing source at {url}")
    size = int(page.collection["data-page-size"])
    check(size > 0, f"Invalid page size for {slug}")
    pages = max(1, (len(items) + size - 1) // size)
    rows = list(page.rows)
    for number in range(2, pages + 1):
        url = f"{base}page/{number}/"
        check(url in routes, f"Missing publisher page: {url}")
        extra = _PublisherPage(get(url, "text/html").decode())
        extra.validate(url)
        check(extra.collection["data-index"] == index,
              f"Mixed release at {url}")
        rows.extend(extra.rows)
    check(rows == [links[item["id"]] for item in items],
          f"Visible rows differ from search index for {slug}")

    source_map = re.compile(
        re.escape(f"{SITE}/sitemap-source-{slug}") + r"(-\d+)?\.xml")
    urls = [url for child in children if source_map.fullmatch(child)
            for url in sitemap(get(child, "application/xml"), "urlset", "url")]
    check(Counter(urls) == Counter(SITE + link for link in links.values()),
          f"Source sitemap differs for {slug}")
    return {"source": slug, "state": status, "records": len(records),
            "results": len(browse), "review": len(review),
            "pages": pages, "sitemap": len(urls),
            "attempt": meta.get("last_attempt_at"),
            "success": meta.get("last_success_at")}


def _publishers(selection, children, routes):
    """Select publishers from directories in the pinned checkout."""
    root = Path(__file__).resolve().parents[1] / "data-source" / "datas"
    folders = {path.name: path for path in root.iterdir()
               if path.is_dir() and not path.is_symlink()
               and re.fullmatch(r"[a-z0-9]+(-[a-z0-9]+)*", path.name)}
    if selection == "*":
        prefix = SITE + "/sources/publisher/"
        live = {url for url in routes if url.startswith(prefix)
                and "/page/" not in url}
        check(live == {prefix + name + "/" for name in folders},
              "Live publisher directory differs from pinned data")
    names = (sorted(folders) if selection == "*" else
             list(dict.fromkeys(part.strip() for part in selection.split(","))))
    check(names and all(name in folders for name in names),
          "Requested publisher missing from pinned data")
    for name in names:
        result = _publisher(folders[name], children, routes)
        print(json.dumps(result, sort_keys=True), flush=True)


def production(baseline, publishers=""):
    for path, media_type in (("/", "text/html"), ("/robots.txt", "text/plain"),
                             ("/llms.txt", "text/plain"), ("/sitemap.xml", "application/xml")):
        get(SITE + path, media_type, method="HEAD")
    children = discovery(lambda path, media: get(SITE + path, media))
    pages = SITE + "/sitemap-pages.xml"
    check(pages in children, "Missing page sitemap")
    routes = sitemap(get(pages, "application/xml"), "urlset", "url")
    sample = next((url for url in children if url != pages), None)
    if sample:
        details = sitemap(get(sample, "application/xml"), "urlset", "url")
        routes.append(details[0])
    paths = ["/", "/opportunities/", "/sources/", "/about/", "/collection/"]
    if not baseline:
        paths.extend(["/study-in-europe/", "/internships-in-europe/", "/scholarships-in-europe/"])
    for path in paths:
        check(SITE + path in routes, f"Missing sitemap URL: {path}")
        Page(get(SITE + path, "text/html").decode()).validate(SITE + path)
    if sample:
        Page(get(details[0], "text/html").decode()).validate(details[0])
    if publishers:
        _publishers(publishers, children, routes)
    return {"mode": "production", "sitemap_children": len(children),
            "page_sitemap_urls": len(routes) - bool(sample)}


def built(root):
    children = discovery(lambda path, _: (root / path.lstrip("/")).read_bytes())
    locations = [
        url for child in children
        for url in sitemap((root / urlsplit(child).path.lstrip("/")).read_bytes(), "urlset", "url")
    ]
    report = json.loads((root / "build-report.json").read_bytes())
    routes = set(report["routes"])
    navigation = {
        route for route in routes
        if route.startswith(("/opportunities/", "/countries/"))
        and (route.endswith("/unknown/") or re.search(r"/page/\d+/$", route))
    }
    expected = {SITE + route for route in routes - navigation}
    check(len(locations) == len(expected) and set(locations) == expected,
          "Sitemap URLs differ from the expected canonical landing and detail pages")
    links = {}
    for route in routes:
        page = Page((root / route.lstrip("/") / "index.html").read_text(encoding="utf-8"))
        page.validate(SITE + route)
        links[route] = set()
        for href in page.links:
            target = urlsplit(urljoin(SITE + route, href))
            if target.netloc == urlsplit(SITE).netloc:
                check(target.path in routes or (root / target.path.lstrip("/")).is_file(),
                      f"Broken link: {route} → {href}")
                if target.path in routes:
                    links[route].add(target.path)
    seen = {"/"}
    pending = deque(seen)
    while pending:
        for route in links[pending.popleft()] - seen:
            seen.add(route)
            pending.append(route)
    check(routes == seen, f"Unreachable from home: {sorted(routes - seen)[:10]}")
    return {"mode": "build", "urls": len(routes), "sitemap_urls": len(locations),
            "navigation_only": len(navigation), "sitemap_children": len(children),
            "record_kinds": dict(Counter(row["kind"] for row in report["records"]))}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--build", type=Path, help="Validate a local production build")
    parser.add_argument("--baseline", action="store_true", help="Probe before the guide release")
    parser.add_argument("--publishers", default="",
                        help="Live publisher slugs separated by commas, or *")
    options = parser.parse_args()
    if options.build and options.publishers:
        parser.error("--publishers requires the live site")
    result = (built(options.build) if options.build
              else production(options.baseline, options.publishers))
    print(json.dumps(result, sort_keys=True))
