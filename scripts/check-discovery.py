"""Validate public discovery endpoints or the complete static build."""

import argparse
from collections import Counter, deque
from html.parser import HTMLParser
import json
from pathlib import Path
from urllib.parse import urljoin, urlsplit
from urllib.request import Request, urlopen
from xml.etree import ElementTree

SITE = "https://youthopps.org"
NS = "{http://www.sitemaps.org/schemas/sitemap/0.9}"


def check(condition, message):
    if not condition:
        raise ValueError(message)


def get(url, media_type, method="GET"):
    request = Request(url, headers={"User-Agent": "YouthOppsDiscoMonitor/1.0"},
                      method=method)
    with urlopen(request, timeout=20) as response:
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


def production(baseline):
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
    check(len(locations) == len(routes) and {SITE + route for route in routes} == set(locations),
          "Sitemap URLs differ from generated routes")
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
    return {"mode": "build", "urls": len(routes), "sitemap_children": len(children),
            "record_kinds": dict(Counter(row["kind"] for row in report["records"]))}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--build", type=Path, help="Validate a local production build")
    parser.add_argument("--baseline", action="store_true", help="Probe before the guide release")
    options = parser.parse_args()
    print(json.dumps(built(options.build) if options.build else production(options.baseline), sort_keys=True))
