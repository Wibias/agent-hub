"""Review single-line caption samples from a decoded local export."""
import argparse
import json
import math
import os
from pathlib import Path
import unicodedata

import cv2
import numpy as np


def crop(image, box):
    x, y, right, bottom = box
    if not (0 <= x < right <= 1 and 0 <= y < bottom <= 1):
        raise ValueError("Expected normalized xyxy box")
    h, w = image.shape[:2]
    region = image[int(y*h):int(bottom*h), int(x*w):int(right*w)]
    if not region.size:
        raise ValueError("Empty crop")
    return region


def normalize(text):
    return unicodedata.normalize("NFC", " ".join(text.split()))


def inspect(frame, sample, model):
    band = crop(frame, sample["band"])
    result = next(iter(model.predict(np.ascontiguousarray(band))))
    words = sorted(zip(result["rec_boxes"], result["rec_texts"], result["rec_scores"],
                       strict=True), key=lambda row: row[0][0])
    actual = normalize(" ".join(row[1] for row in words))
    flags = []
    if not actual or actual != normalize(sample["text"]):
        flags.append("missing-or-different")
    if any(not math.isfinite(score) or score < .9 for _, _, score in words):
        flags.append("uncertain")
    if any(left <= 1 or top <= 1 or right >= band.shape[1]-1 or bottom >= band.shape[0]-1
           for (left, top, right, bottom), _, _ in words):
        flags.append("edge")
    height, width = frame.shape[:2]
    bx, by = int(sample["band"][0]*width), int(sample["band"][1]*height)
    for face in sample.get("faces", []):
        crop(frame, face)
        x, y, r, b = face
        if any(bx+left < r*width and bx+right > x*width and
               by+top < b*height and by+bottom > y*height
               for (left, top, right, bottom), _, _ in words):
            flags.append("face-overlap")
            break
    gray = cv2.cvtColor(band, cv2.COLOR_BGR2GRAY)
    spread = float(np.percentile(gray, 99) - np.percentile(gray, 1))
    if spread < 50:
        flags.append("low-luma-spread")
    yellow = []
    if "active" in sample:
        for box in sample["wordBoxes"]:
            hsv = cv2.cvtColor(crop(frame, box), cv2.COLOR_BGR2HSV)
            yellow.append(float(np.mean(cv2.inRange(hsv, (18, 100, 120), (40, 255, 255)) > 0)))
        if not yellow or not 0 <= sample["active"] < len(yellow):
            raise ValueError("Invalid active word index")
        if [i for i, fraction in enumerate(yellow) if fraction > .02] != [sample["active"]]:
            flags.append("highlight")
    return dict(frame=sample["frame"], band=sample["band"], expected=sample["text"], actual=actual,
                confidence=[float(row[2]) for row in words], bandBoxes=[row[0].tolist() for row in words],
                lumaSpread=spread, yellow=yellow, flags=flags)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("movie", type=Path)
    parser.add_argument("plan", type=Path)
    parser.add_argument("models", type=Path)
    args = parser.parse_args()
    samples = json.loads(args.plan.read_text(encoding="utf-8-sig"))
    if not isinstance(samples, list) or not samples or not args.movie.is_file():
        parser.error("Provide a local movie and nonempty sample list")
    pending = {}
    for sample in samples:
        index = sample["frame"]
        if type(index) is not int or index < 0 or not normalize(sample["text"]):
            parser.error("Expected nonnegative integer frame and nonempty text")
        pending.setdefault(index, []).append(sample)
    options = {}
    for task, suffix in (("detection", "det"), ("recognition", "rec")):
        name = "PP-OCRv6_small_" + suffix
        folder = args.models.resolve() / name
        for ext in ("json", "pdiparams", "yml"):
            if not (folder / ("inference." + ext)).is_file():
                parser.error(f"Missing inference.{ext} in {folder}")
        options[f"text_{task}_model_name"] = name
        options[f"text_{task}_model_dir"] = str(folder)
    os.environ["PADDLE_PDX_DISABLE_MODEL_SOURCE_CHECK"] = "True"
    from paddleocr import PaddleOCR
    model = PaddleOCR(**options, device="cpu", enable_mkldnn=False,
                      use_doc_orientation_classify=False, use_doc_unwarping=False,
                      use_textline_orientation=False)
    cap = cv2.VideoCapture(str(args.movie.resolve()), cv2.CAP_FFMPEG)
    rows = []
    try:
        for i in range(max(pending)+1):
            if not cap.grab():
                raise RuntimeError(f"Decode stopped at frame {i}")
            if i in pending:
                ok, frame = cap.retrieve()
                if not ok:
                    raise RuntimeError(f"Cannot read frame {i}")
                rows.extend(inspect(frame, sample, model) for sample in pending[i])
    finally:
        cap.release()
    print(json.dumps(rows, allow_nan=False))
    return 2 if any(row["flags"] for row in rows) else 0


if __name__ == "__main__":
    raise SystemExit(main())
