"""Lightweight DOM naming/reference checks for this project's literal HTML/CSS/JS.
Run from anywhere: python tools/check_dom_names.py
No third-party dependencies. Not a general-purpose CSS or JavaScript parser.
"""
from collections import Counter
from html.parser import HTMLParser
from pathlib import Path
import ast
import re
import sys

ROOT = Path(__file__).resolve().parents[1]
TOKEN = r"[a-z][a-z0-9]*(?:-[a-z0-9]+)*"
CLASS = re.compile(rf"{TOKEN}(?:__{TOKEN})?(?:--{TOKEN})?\Z")
ID = re.compile(rf"{TOKEN}\Z")
FRAMEWORK_CLASSES = {"block-container", "anchor-link"}
FRAMEWORK_IDS = {"MainMenu"}


class Markup(HTMLParser):
    def __init__(self):
        super().__init__()
        self.classes = set()
        self.ids = []
        self.labels = []

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        self.classes.update((attrs.get("class") or "").split())
        if attrs.get("id"):
            self.ids.append(attrs["id"])
        if attrs.get("for"):
            self.labels.append(attrs["for"])


markup = Markup()
for file in [ROOT / "src/uniplanner/main.py", *sorted((ROOT / "assets/components").rglob("*.html"))]:
    source = file.read_text(encoding="utf-8")
    if file.suffix == ".py":
        # Literal HTML embedded in st.markdown / st.html (including nested calls).
        for node in ast.walk(ast.parse(source)):
            if isinstance(node, ast.Constant) and isinstance(node.value, str) and re.search(r"<[a-zA-Z][^>]*>", node.value):
                markup.reset()
                markup.feed(node.value)
                markup.close()
    else:
        markup.reset()
        markup.feed(source)
        markup.close()

classes = set(markup.classes)
ids = set(markup.ids)
references = []
errors = []


def selector_refs(selector, where):
    for name in re.findall(r"\.([a-zA-Z_][\w-]*)", selector):
        if name not in FRAMEWORK_CLASSES:
            references.append(("class", name, where))
    for name in re.findall(r"#([a-zA-Z_][\w-]*)", selector):
        if name not in FRAMEWORK_IDS:
            references.append(("id", name, where))


for file in sorted((ROOT / "assets/scripts").rglob("*.js")):
    source = file.read_text(encoding="utf-8")
    where = str(file.relative_to(ROOT))
    for match in re.finditer(r"\bclassName\s*=\s*(['\"])(.*?)\1", source):
        classes.update(match[2].split())
    for match in re.finditer(r"\bclassList\.(add|remove|toggle|contains)\(\s*(['\"])(.*?)\2", source):
        if match[1] in ("add", "toggle"):
            classes.add(match[3])
        else:
            references.append(("class", match[3], where))
    for match in re.finditer(r"\bgetElementById\(\s*(['\"])(.*?)\1", source):
        references.append(("id", match[2], where))
    for match in re.finditer(r"\b(?:querySelector(?:All)?|closest|matches)\(\s*(['\"`])(.*?)\1", source, re.S):
        selector_refs(re.sub(r"\$\{[^}]*\}", "", match[2]), where)

for file in sorted((ROOT / "assets/styles").rglob("*.css")):
    source = re.sub(r"/\*.*?\*/", "", file.read_text(encoding="utf-8"), flags=re.S)
    where = str(file.relative_to(ROOT))
    # Inspect literal selector preludes, not declarations (e.g. decimal values / hex colors).
    for selector in re.findall(r"([^{}]+)\{", source):
        if selector.strip().startswith("@"):
            continue
        selector_refs(selector, where)
        if re.search(r"#[a-zA-Z_][\w-]*", selector) and file.name != "base.css":
            errors.append(f"{where}: custom styles must use classes, not IDs: {selector.strip()}")

for name in sorted(classes):
    if not CLASS.fullmatch(name):
        errors.append(f"Invalid BEM class: {name}")
    block = re.split(r"__|--", name)[0]
    if block not in classes:
        errors.append(f"Missing block class for {name}: {block}")
    if "--" in name and name.split("--", 1)[0] not in classes:
        errors.append(f"Missing base class for modifier: {name}")
for name, count in sorted(Counter(markup.ids).items()):
    if not ID.fullmatch(name):
        errors.append(f"Invalid kebab-case ID: {name}")
    if count > 1:
        errors.append(f"Duplicate ID: {name} ({count})")
for name in markup.labels:
    references.append(("id", name, "HTML label[for]"))
for kind, name, where in sorted(set(references)):
    if name not in (classes if kind == "class" else ids):
        errors.append(f"{where}: undefined {kind}: {name}")

if errors:
    print("\n".join(errors), file=sys.stderr)
    sys.exit(1)
print(f"PASS: {len(classes)} custom classes, {len(ids)} unique IDs, {len(set(references))} selector/label references.")
