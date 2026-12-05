"""Bundle the studio and its offline detectors into one HTML file."""
from base64 import b64encode
import json
from pathlib import Path
import sys
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parents[1]
MODEL_FILES = {
    "person": "haarcascade_frontalface_alt2.xml",
    "animal": "haarcascade_frontalcatface.xml",
}


def cascade(name):
    model = ET.parse(ROOT / "models" / name).getroot().find("cascade")
    features = [
        [list(map(float, rectangle.text.split())) for rectangle in feature.find("rects")]
        for feature in model.find("features")
    ]
    stages = []
    for stage in model.find("stages"):
        trees = [
            [list(map(float, tree.findtext("internalNodes").split())),
             list(map(float, tree.findtext("leafValues").split()))]
            for tree in stage.find("weakClassifiers")
        ]
        stages.append([float(stage.findtext("stageThreshold")), trees])
    return [int(model.findtext("width")), features, stages]


def build(destination):
    html = (ROOT / "src/index.html").read_text(encoding="utf-8")
    models = {kind: cascade(name) for kind, name in MODEL_FILES.items()}
    notices = [
        (ROOT / "models" / name).read_text(encoding="utf-8").split("<!--", 1)[1].split("-->", 1)[0]
        for name in MODEL_FILES.values()
    ]
    notices.append((ROOT / "fonts/OFL.txt").read_text(encoding="utf-8"))
    license_text = "\n".join(line.rstrip() for notice in notices for line in notice.splitlines())
    script = (
        "/*\n" + license_text + "\n*/\n"
        "const MODELS = " + json.dumps(models, separators=(",", ":")) + ";\n"
        + "\n".join((ROOT / "src" / name).read_text(encoding="utf-8")
                    for name in ("detector.js", "graphics.js", "studio.js"))
    )
    font = b64encode((ROOT / "fonts/BarlowCondensed-ExtraBold.ttf").read_bytes()).decode("ascii")
    style = (ROOT / "src/studio.css").read_text(encoding="utf-8").replace("FONT_DATA", font)
    html = html.replace("/* STYLES */", style).replace("/* SCRIPTS */", script)
    destination.parent.mkdir(parents=True, exist_ok=True)
    destination.write_text(html, encoding="utf-8")


if __name__ == "__main__":
    build(Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "PraticoPixel.html")
