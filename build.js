name: Build RSS Page

on:
  schedule:
    - cron: "0 0 * * *"
  workflow_dispatch:

permissions:
  contents: write

jobs:
  build:
    runs-on: ubuntu-latest

    steps:
      - name: Checkout
        uses: actions/checkout@v4

      - name: Install dependencies
        run: pip install requests

      - name: Generate RSS HTML
        run: |
          python3 - << 'EOF'
          import html
          import re
          import requests
          import xml.etree.ElementTree as ET

          url = "https://www.lostinberlin.com/feed/"
          r = requests.get(url, timeout=20)
          r.raise_for_status()

          root = ET.fromstring(r.content)
          items = root.findall(".//item")

          MEDIA_NS = "{http://search.yahoo.com/mrss/}"

          html_out = """<!doctype html>
          <html>
          <head>
            <meta charset="utf-8">
            <title>RSS Feed</title>
          </head>
          <body>
            <h1>LostInBerlin Articles</h1>
            <ul>
          """

          for item in items:
              title_el = item.find("title")
              link_el = item.find("link")
              if title_el is None or link_el is None:
                  continue

              title = (title_el.text or "").strip()
              link = (link_el.text or "").strip()

              thumb = None
              mc = item.find(f"{MEDIA_NS}content")
              mt = item.find(f"{MEDIA_NS}thumbnail")
              enc = item.find("enclosure")

              if mc is not None and mc.attrib.get("url"):
                  thumb = mc.attrib["url"]
              elif mt is not None and mt.attrib.get("url"):
                  thumb = mt.attrib["url"]
              elif enc is not None and enc.attrib.get("url"):
                  thumb = enc.attrib["url"]
              else:
                  desc_el = item.find("description")
                  if desc_el is not None and desc_el.text:
                      desc_text = html.unescape(desc_el.text)
                      m = re.search(r'<img[^>]+src=["\']([^"\']+)["\']', desc_text)
                      if m:
                          thumb = m.group(1)

              safe_title = html.escape(title)
              safe_link = html.escape(link)
              img_html = ""
              if thumb:
                  safe_thumb = html.escape(thumb)
                  img_html = f'<img src="{safe_thumb}" alt="{safe_title}" width="160" loading="lazy"> '

              html_out += f'<li>{img_html}<a href="{safe_link}" target="_blank">{safe_title}</a></li>\n'

          html_out += "</ul></body></html>"

          with open("index.html", "w", encoding="utf-8") as f:
              f.write(html_out)
          EOF

      - name: Commit & Push safely
        run: |
          git config user.name "github-actions"
          git config user.email "github-actions@github.com"

          git add index.html

          if git diff --cached --quiet; then
            echo "No changes"
            exit 0
          fi

          git commit -m "update rss"
          git pull --rebase origin main
          git push origin HEAD:main
