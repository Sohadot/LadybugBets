"""Checks on the static site in site/. Standard library only.

Run:
    python -m unittest discover -s tests -p "test_*.py"
"""

import os
import re
import struct
import unittest
from html.parser import HTMLParser
from urllib.parse import urlparse

SITE = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "site")
ORIGIN = "https://ladybugbets.com"
PAGES = {"index.html": "/", "probability/index.html": "/probability/",
         "compare/index.html": "/compare/"}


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
        self.pages = {path: Page(path) for path in PAGES}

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
                full = os.path.normpath(os.path.join(SITE, os.path.dirname(path), file)) if file else os.path.join(SITE, path)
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

    def test_social_card_is_1200_by_630(self):
        with open(os.path.join(SITE, "assets", "brand", "social-card.png"), "rb") as handle:
            self.assertEqual(struct.unpack(">II", handle.read(24)[16:24]), (1200, 630))


if __name__ == "__main__":
    unittest.main()
