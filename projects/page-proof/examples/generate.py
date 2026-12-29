"""Build our fictional benchmark report using only standard PDF drawing commands."""

from pathlib import Path

INK = "0.08 0.16 0.24"
SEA = "0.02 0.40 0.36"
MUTE = "0.32 0.39 0.45"


def text(x, y, value, size=12, face="F", color=INK):
    safe = value.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")
    return f"{color} rg BT /{face} {size} Tf {x} {792 - y} Td ({safe}) Tj ET\n"


def block(x, y, w, h, color):
    return f"{color} rg {x} {792 - y - h} {w} {h} re f\n"


def draw(number, title, section):
    return (
        block(52, 43, 11, 11, SEA)
        + text(74, 53, "HARBOR  /  FIELD NOTES", 10, "B", SEA)
        + text(452, 53, section, 10, "B", MUTE)
        + block(52, 72, 508, 1, "0.79 0.84 0.84")
        + text(52, 145, title, 29, "B")
        + block(52, 724, 508, 1, "0.79 0.84 0.84")
        + text(52, 746, "Fictional data for citation practice", 10, "F", MUTE)
        + text(516, 746, f"{number}   /   4", 10, "B", SEA)
    )


def prose(y, lines):
    return "".join(text(52, y + i * 18, s) for i, s in enumerate(lines))


def document(pages):
    refs = " ".join(f"{5 + 2 * i} 0 R" for i in range(len(pages)))
    objects = [
        "<< /Type /Catalog /Pages 2 0 R >>",
        f"<< /Type /Pages /Kids [{refs}] /Count {len(pages)} >>",
        "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
        "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>",
    ]
    for i, data in enumerate(pages):
        objects.append(
            "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] "
            "/Resources << /Font << /F 3 0 R /B 4 0 R >> >> "
            f"/Contents {6 + 2 * i} 0 R >>"
        )
        objects.append(f"<< /Length {len(data.encode('ascii'))} >>\nstream\n" + data + "endstream")
    out = b"%PDF-1.4\n%\xe2\xe3\xcf\xd3\n"
    offsets = []
    for i, obj in enumerate(objects, 1):
        offsets.append(len(out))
        out += f"{i} 0 obj\n{obj}\nendobj\n".encode("ascii")
    at = len(out)
    out += f"xref\n0 {len(objects) + 1}\n0000000000 65535 f \n".encode("ascii")
    out += "".join(f"{p:010d} 00000 n \n" for p in offsets).encode("ascii")
    return (
        out
        + f"trailer\n<< /Root 1 0 R /Size {len(objects) + 1} >>\nstartxref\n{at}\n%%EOF\n".encode(
            "ascii"
        )
    )


def build():
    first = draw(1, "When does a request succeed?", "01    SUMMARY")
    first += prose(
        192,
        [
            "A repeated request can reuse work. A first visit often cannot.",
            "We compare three fictional routing policies with identical request lists.",
            "Read the column labels before using a success percentage.",
        ],
    )
    first += block(52, 294, 508, 122, "0.91 0.96 0.95")
    first += text(76, 330, "Reading guide", 14, "B", SEA) + text(
        76, 363, "02   Results      /      03   Trial conditions      /      04   Limitations"
    )
    second = draw(2, "Success by cache state", "02    RESULTS")
    second += prose(
        192,
        [
            "The router receives identical input in both columns.",
            "Warm trials can reuse a previous result. Cold trials start from an empty cache.",
        ],
    )
    second += text(
        52, 280, "Table 1. Successful requests by routing policy and cache state.", 12, "B", SEA
    )
    second += block(52, 308, 508, 24, "0.91 0.96 0.95")
    for i, row in enumerate(
        [
            ("Policy", "Cold", "Warm"),
            ("Ferry", "76.2%", "88.4%"),
            ("Lantern", "88.4%", "92.1%"),
            ("Quay", "79.3%", "N/A"),
        ]
    ):
        for x, value in zip((62, 270, 432), row):
            second += text(x, 324 + i * 24, value, 12, "F" if i else "B")
    second += block(52, 409, 508, 1, "0.79 0.84 0.84")
    second += prose(451, ["N/A indicates an unrecorded trial. No estimate was substituted."])
    second += text(52, 553, "Which requests counted?", 14, "B", SEA)
    second += prose(
        581,
        [
            "Only authenticated requests were counted. Retries were excluded.",
            "The denominator is the number of eligible first attempts.",
        ],
    )
    third = draw(3, "A repeatable trial", "03    METHOD")
    third += text(52, 205, "Cache reset", 14, "B", SEA)
    third += prose(
        236,
        [
            "We cleared the cache before every first visit. In the repeat condition,",
            "we replayed the same identifier after an initial successful request.",
        ],
    )
    third += text(52, 385, "Time limit", 14, "B", SEA)
    third += prose(
        416,
        [
            "A response had to arrive within 150 milliseconds.",
            "We did not vary this deadline or test a second region.",
        ],
    )
    fourth = draw(4, "What the data cannot tell us", "04    SCOPE")
    fourth += prose(
        199,
        [
            "All requests came from a single region on a wired connection.",
            "Mobile networks and anonymous visitors were outside the study.",
            "The experiment did not measure battery use or storage costs.",
        ],
    )
    return document([first, second, third, fourth])


if __name__ == "__main__":
    import argparse

    p = argparse.ArgumentParser()
    p.add_argument("--out", type=Path, default=Path("report.pdf"))
    args = p.parse_args()
    with args.out.open("xb") as out:
        out.write(build())
