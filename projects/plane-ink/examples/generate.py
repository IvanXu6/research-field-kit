"""Draw a test sign and its second view with a recorded projective transform.

Everything is generated locally with OpenCV drawing primitives. No photo,
device identifiers, downloaded textures, or external fonts are required.
"""

import argparse
from pathlib import Path
import numpy as np
import cv2

WIDTH, HEIGHT = 900, 620
SOURCE = np.float32([[0, 0], [899, 0], [899, 619], [0, 619]])
TARGET = np.float32([[148, 80], [909, 142], [820, 647], [58, 568]])


def ground_truth():
    return cv2.getPerspectiveTransform(SOURCE, TARGET)


def poster(seed=72):
    img = np.full((HEIGHT, WIDTH, 3), [239, 244, 247], np.uint8)
    rng = np.random.default_rng(seed)
    ink = (62, 47, 29)
    pine = (94, 104, 19)
    yellow = (55, 202, 252)
    rust = (34, 82, 205)
    white = (250, 252, 252)

    def line(a, b, col=ink, size=2):
        cv2.line(img, a, b, col, size, cv2.LINE_AA)

    def rect(a, b, col):
        cv2.rectangle(img, a, b, col, -1)

    def word(s, x, y, k=0.6, col=ink, w=1):
        cv2.putText(img, s, (x, y), cv2.FONT_HERSHEY_SIMPLEX, k, col, w, cv2.LINE_AA)

    def circ(pt, r, col):
        cv2.circle(img, pt, r, col, -1, cv2.LINE_AA)

    rect((0, 0), (899, 124), ink)
    word("FIELD OFFICE", 41, 52, 0.77, white, 2)
    word("Building directory   /   East wing", 40, 96, 1.01, white, 2)
    rect((719, 28), (850, 95), yellow)
    word("02", 744, 79, 1.65, ink, 3)
    for i in range(5):
        y = 164 + 82 * i
        name = ["Acoustics", "Meeting room", "Workshop", "Print studio", "Equipment"][i]
        color = [pine, ink, rust, pine, ink][i]
        rect((43, y), (103, y + 46), color)
        word("A" + str(i + 1), 52, y + 32, 0.84, white, 2)
        word(name, 126, y + 29, 0.72, ink, 2)
        line((43, y + 62), (334, y + 62), (190, 198, 196), 1)
    rect((376, 160), (855, 543), white)
    line((402, 184), (402, 518), ink, 4)
    line((402, 184), (828, 184), ink, 4)
    line((828, 184), (828, 518), ink, 4)
    line((402, 518), (828, 518), ink, 4)
    line((582, 184), (582, 475), ink, 4)
    line((669, 229), (669, 518), ink, 4)
    line((402, 334), (582, 334), ink, 4)
    line((669, 274), (828, 274), ink, 4)
    line((669, 403), (828, 403), ink, 4)
    for i, (x, y) in enumerate([(492, 252), (492, 425), (750, 225), (750, 336), (750, 460)]):
        for _ in range(8 + i):
            xx, yy = x + int(rng.integers(-55, 56)), y + int(rng.integers(-34, 34))
            if abs(xx - x) < 27 and abs(yy - y) < 28:
                continue
            col = tuple(int(k) for k in rng.integers(110, 200, size=3))
            if rng.random() > 0.55:
                rect((xx - 6, yy - 5), (xx + 6, yy + 5), col)
            else:
                circ((xx, yy), int(rng.integers(3, 8)), col)
        circ((x, y), 24, [pine, ink, rust, pine, ink][i])
        word("A" + str(i + 1), x - 14, y + 7, 0.61, white, 2)
    for k in range(6):
        line((598, 448 + 9 * k), (652, 448 + 9 * k), ink, 3)
    circ((625, 313), 15, rust)
    circ((625, 313), 7, white)
    word("YOU", 603, 357, 0.58, rust, 2)
    word("ARE", 605, 377, 0.55, rust, 2)
    word("HERE", 600, 397, 0.55, rust, 2)
    word("STAIRS", 585, 571, 0.54, ink, 1)
    word("A  /  002", 41, 590, 0.65, ink, 1)
    word(f"SIGN   {seed}", 737, 588, 0.57, ink, 1)
    for x, y in [(22, 20), (877, 20), (877, 597), (22, 597)]:
        circ((x, y), 9, white)
        circ((x, y), 5, ink)
        circ((x, y), 2, yellow)
    return img


def pair():
    a = poster()
    b = cv2.warpPerspective(
        a, ground_truth(), (980, 720), flags=cv2.INTER_LINEAR, borderValue=(163, 183, 186)
    )
    b = cv2.convertScaleAbs(b, alpha=0.92, beta=3)
    return a, b


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--dir", type=Path, default=Path("."))
    dest = p.parse_args().dir
    dest.mkdir(parents=True, exist_ok=True)
    paths = [dest / name for name in ("a.png", "b.png")]
    if any(x.exists() for x in paths):
        raise FileExistsError("Use an empty directory.")
    for path, data in zip(paths, pair()):
        with path.open("xb") as f:
            f.write(cv2.imencode(".png", data)[1].tobytes())


if __name__ == "__main__":
    main()
