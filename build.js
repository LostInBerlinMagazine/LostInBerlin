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
          import re
          import requests
          import xml.etree.ElementTree as ET

          url = "https://www.lostinberlin.com/feed/"
          r = requests.get(url, timeout=20)
          r.raise_for_status()

          root = ET.fromstring(r.content)
          items = root.findall(".//item")

          ns = {
              "media": "http://search.yahoo.com/mrss/",
              "content": "http://purl.org/rss/1.0/modules/content/",
          }

          html = """<!doctype html>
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
              title = item.find("title")
              link = item.find("link")

              thumb = None
              media_content = item.find("media:content", ns)
              media_thumb = item.find("media:thumbnail", ns)
              enclosure = item.find("enclosure")
              content_encoded = item.find("content:encoded", ns)

              if media_content is not None and media_content.attrib.get("url"):
                  thumb = media_content.attrib["url"]
              elif media_thumb is not None and media_thumb.attrib.get("url"):
                  thumb = media_thumb.attrib["url"]
              elif enclosure is not None and enclosure.attrib.get("url"):
                  thumb = enclosure.attrib["url"]
              elif content_encoded is not None and content_encoded.text:
                  m = re.search(r'<img[^>]+src=["\']([^"\']+)["\']', content_encoded.text)
                  if m:
                      thumb = m.group(1)

              if title is not None and link is not None:
                  img_html = ""
                  if thumb:
                      img_html = f'<img src="{thumb}" alt="{title.text}" width="160" loading="lazy"> '
                  html += f'<li>{img_html}<a href="{link.text}" target="_blank">{title.text}</a></li>\n'

          html += "</ul></body></html>"

          with open("index.html", "w", encoding="utf-8") as f:
              f.write(html)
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
