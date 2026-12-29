"""Data shared by the browser UI and the self-contained offline sample."""

from launch import ROOT as BASE

DEMO = BASE / "examples/desk.mp4"
PRESETS = [
    ("多处联动", "改一个字段，另外两个地方同时变化"),
    ("重开后还在", "人数改成 15，保存后重开还在吗？"),
    ("变回原价", "把价格调到 160 没保存，重开又变回去了吗？"),
    ("没改成 80", "把人数改成 80 以后保存成功了吗？"),
]


def ui_data(idx, folder):
    from proof import overview
    from footage import cv2, np, jpg
    import base64

    def thumb(i):
        raw = (folder / (str(i) + ".jpg")).read_bytes()
        if folder:
            raw = jpg(cv2.imdecode(np.frombuffer(raw, np.uint8), cv2.IMREAD_COLOR), 216, 73)
        return "data:image/jpeg;base64," + base64.b64encode(raw).decode()

    tiny = [
        dict(
            at=v["t"],
            img=thumb(v["id"]),
            items=[[it["text"], *it["b"], it["conf"]] for it in v["items"]],
        )
        for v in idx.states
    ]
    return {**overview(idx), "states": tiny}


def presets(idx):
    from proof import answers

    return [dict(label=title, answer=answers(idx, q)) for title, q in PRESETS]
