"""Fills in the company details and writes the finished site to ./public."""
import re, shutil
EMAIL = "support@nachoenterprisesllc.com"  # contact address; while empty, the Contact section and its links are left out
LEGAL = "Nacho Enterprises"  # set to the exact registered LLC name once confirmed
shutil.copytree("site", "public", dirs_exist_ok=True)
html = open("site/index.html", encoding="utf-8").read()
if not EMAIL:
    html = re.sub(r"<!--contact-->.*?<!--/contact-->", "", html, flags=re.S)
html = re.sub(r"<!--/?contact-->", "", html).replace("@@EMAIL@@", EMAIL).replace("@@LEGAL@@", LEGAL)
assert "@@" not in html
open("public/index.html", "w", encoding="utf-8").write(html)
