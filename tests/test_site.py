"""Checks on the static site in site/. Standard library only.

Run:
    python -m unittest discover -s tests -p "test_*.py"
"""

import json
import os
import re
import struct
import unittest
from html.parser import HTMLParser
from urllib.parse import urlparse

SITE = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "site")
ORIGIN = "https://ladybugbets.com"
PAGES = {"index.html": "/", "probability/index.html": "/probability/",
         "compare/index.html": "/compare/",
         "learn/index.html": "/learn/",
         "learn/more-than-100-percent/index.html": "/learn/more-than-100-percent/",
         "learn/one-outcome-and-calibration/index.html": "/learn/one-outcome-and-calibration/",
         "learn/aleatory-vs-epistemic-uncertainty/index.html": "/learn/aleatory-vs-epistemic-uncertainty/",
         "learn/price-is-not-a-poll/index.html": "/learn/price-is-not-a-poll/",
         "learn/decimal-fractional-american-odds/index.html": "/learn/decimal-fractional-american-odds/"}
NOT_FOUND = "404.html"
SOCIAL_CARD = "/assets/brand/social-card-v2.png"


class Page(HTMLParser):
    def __init__(self, path):
        super().__init__()
        self.tags = []
        with open(os.path.join(SITE, path), encoding="utf-8") as handle:
            self.source = handle.read()
        self.feed(self.source)

    def handle_starttag(self, tag, attrs):
        self.tags.append((tag, dict(attrs)))

    def meta(self, key):
        return [a.get("content") for t, a in self.tags
                if t == "meta" and key in (a.get("name"), a.get("property"))]


class SiteTests(unittest.TestCase):
    def setUp(self):
        self.pages = {path: Page(path) for path in [*PAGES, NOT_FOUND]}

    def test_discovery_metadata(self):
        for path, route in PAGES.items():
            page = self.pages[path]
            canonical = [a["href"] for t, a in page.tags if t == "link" and a.get("rel") == "canonical"]
            self.assertEqual(canonical, [ORIGIN + route])
            self.assertEqual(page.meta("og:url"), [ORIGIN + route])
            self.assertEqual(page.meta("twitter:card"), ["summary_large_image"])
            for key in ("description", "og:title", "og:image", "og:image:alt", "twitter:image"):
                self.assertEqual(len(page.meta(key)), 1, key)
            self.assertEqual(sum(t == "h1" for t, _ in page.tags), 1)

    def test_local_links_and_assets_resolve(self):
        for path, page in self.pages.items():
            for tag, attrs in page.tags:
                target = attrs.get("href") or attrs.get("src")
                if not target or urlparse(target).scheme:
                    continue
                file, _, fragment = target.partition("#")
                base = SITE if file.startswith("/") else os.path.join(SITE, os.path.dirname(path))
                full = os.path.normpath(os.path.join(base, file.lstrip("/"))) if file else os.path.join(SITE, path)
                if os.path.isdir(full):
                    full = os.path.join(full, "index.html")
                self.assertTrue(os.path.isfile(full), f"{path}: {target}")
                if fragment:
                    with open(full, encoding="utf-8") as handle:
                        self.assertIn(f'id="{fragment}"', handle.read())

    def test_nothing_is_loaded_from_or_sent_to_third_parties(self):
        for path, page in self.pages.items():
            self.assertIn("default-src 'none'", page.source)
            for tag, attrs in page.tags:
                if tag in ("script", "img", "iframe") and attrs.get("src"):
                    self.assertFalse(urlparse(attrs["src"]).netloc, path)
        for name in sorted(n for n in os.listdir(os.path.join(SITE, "assets")) if n.endswith(".js")):
            with open(os.path.join(SITE, "assets", name), encoding="utf-8") as handle:
                self.assertIsNone(re.search(r"\bfetch\(|XMLHttpRequest|sendBeacon|localStorage|document\.cookie", handle.read()), name)

    def test_sitemap_lists_every_page(self):
        with open(os.path.join(SITE, "sitemap.xml"), encoding="utf-8") as handle:
            self.assertEqual(set(re.findall(r"<loc>(.*?)</loc>", handle.read())),
                             {ORIGIN + route for route in PAGES.values()})

    def test_titles_and_descriptions_are_unique(self):
        titles = [re.search(r"<title>(.*?)</title>", p.source)[1] for p in self.pages.values()]
        self.assertEqual(len(set(titles)), len(titles))
        for path in PAGES:
            page = self.pages[path]
            title = re.search(r"<title>(.*?)</title>", page.source)[1]
            self.assertEqual(page.meta("og:title") + page.meta("twitter:title"), [title, title])
        self.assertEqual(len({p.meta("description")[0] for k, p in self.pages.items() if k in PAGES}), len(PAGES))

    def test_every_page_is_linked_from_the_text_of_another(self):
        linked = set()
        for path in PAGES:
            main = self.pages[path].source.split("<main", 1)[1].split("</main>", 1)[0]
            for target in re.findall(r'href="([^"#:]+)[#"]', main):
                linked.add(os.path.normpath(os.path.join("/", os.path.dirname(path), target)))
        self.assertEqual(linked, {os.path.normpath(route) for route in PAGES.values()})

    def test_every_page_has_the_same_main_navigation(self):
        for path, page in self.pages.items():
            nav = re.search(r'<nav aria-label="Main">(.*?)</nav>', page.source, re.S)[1]
            self.assertEqual(re.findall(r">([^<]+)</a>", nav),
                             ["The Spot", "Probability Lab", "Compare", "Learn", "Limits"], path)

    def test_learn_lists_every_lesson_in_reading_order(self):
        source = self.pages["learn/index.html"].source
        order = ["decimal-fractional-american-odds", "more-than-100-percent", "price-is-not-a-poll",
                 "aleatory-vs-epistemic-uncertainty", "one-outcome-and-calibration"]
        lessons = re.search(r'<ol class="lessons" role="list">(.*?)</ol>', source, re.S)[1]
        links = re.findall(r'<a href="([^"]+)/">(.*?)</a>', lessons)
        self.assertEqual([slug for slug, _ in links], order)
        self.assertEqual({f"learn/{slug}/index.html" for slug in order},
                         {path for path in PAGES if path.count("/") == 2})
        data = json.loads(re.search(r'<script type="application/ld\+json">(.*?)</script>', source, re.S)[1])
        self.assertEqual((data["@context"], data["@type"]), ("https://schema.org", "CollectionPage"))
        self.assertEqual(data["publisher"]["@type"], "Organization")
        self.assertEqual(data["mainEntity"]["@type"], "ItemList")
        listed = data["mainEntity"]["itemListElement"]
        self.assertEqual([(item["@type"], item["position"]) for item in listed],
                         [("ListItem", n) for n in range(1, 6)])
        for (slug, title), item in zip(links, listed, strict=True):
            self.assertIn(f"<h1>{title}</h1>", self.pages[f"learn/{slug}/index.html"].source)
            self.assertEqual((item["name"], item["url"]), (title, f"{ORIGIN}/learn/{slug}/"))

    def test_every_html_file_is_known(self):
        found = {os.path.relpath(os.path.join(d, n), SITE)
                 for d, _, names in os.walk(SITE) for n in names if n.endswith(".html")}
        self.assertEqual(found, {*PAGES, NOT_FOUND})

    def test_not_found_page_works_at_any_depth_and_stays_out_of_search(self):
        page = self.pages[NOT_FOUND]
        self.assertEqual(page.meta("robots"), ["noindex"])
        for _, attrs in page.tags:
            target = attrs.get("href") or attrs.get("src")
            if target and not urlparse(target).scheme:
                self.assertTrue(target.startswith(("/", "#")), target)

    def test_visual_constitution_is_referenced_by_governance(self):
        root = os.path.dirname(SITE)
        self.assertTrue(os.path.isfile(os.path.join(root, "docs", "VISUAL_CONSTITUTION.md")))
        for name in ("README.md", "DECISION_LOG.md", os.path.join("docs", "FOUNDATION.md")):
            with open(os.path.join(root, name), encoding="utf-8") as handle:
                self.assertIn("VISUAL_CONSTITUTION.md", handle.read(), name)

    def test_social_card_is_a_1200_by_630_png(self):
        with open(os.path.join(SITE, *SOCIAL_CARD.split("/")), "rb") as handle:
            header = handle.read(24)
        self.assertEqual(header[:8], b"\x89PNG\r\n\x1a\n")
        self.assertEqual(struct.unpack(">II", header[16:24]), (1200, 630))

    def test_every_page_describes_the_same_social_card(self):
        for path in PAGES:
            page = self.pages[path]
            for key, expected in (("og:image", ORIGIN + SOCIAL_CARD), ("twitter:image", ORIGIN + SOCIAL_CARD),
                                  ("og:image:type", "image/png"), ("og:image:width", "1200"),
                                  ("og:image:height", "630")):
                self.assertEqual(page.meta(key), [expected], (path, key))
            alt = page.meta("og:image:alt")
            self.assertEqual(alt, page.meta("twitter:image:alt"), path)
            self.assertEqual(alt, self.pages["index.html"].meta("og:image:alt"), path)
            for text in ("LadybugBets.com", "Spot the Edge.", "Uncertainty is inevitable.", "Understanding is not."):
                self.assertIn(text, alt[0])

    def test_structured_data_uses_json_ld_keywords(self):
        for path in PAGES:
            for block in re.findall(r'<script type="application/ld\+json">(.*?)</script>', self.pages[path].source, re.S):
                data = json.loads(block)
                self.assertEqual(data["@context"], "https://schema.org", path)
                self.assertIn("@type", data, path)
                self.assertNotRegex(block, r'"(context|type)":', path)

    def test_structured_data_uses_the_social_card(self):
        for path in PAGES:
            blocks = re.findall(r'<script type="application/ld\+json">(.*?)</script>', self.pages[path].source, re.S)
            images = [data["image"] for data in map(json.loads, blocks) if "image" in data]
            self.assertEqual(images, [ORIGIN + SOCIAL_CARD] if path.startswith("learn/") else [], path)


if __name__ == "__main__":
    unittest.main()
