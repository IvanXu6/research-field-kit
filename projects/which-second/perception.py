"""CPU visual text extraction and text embeddings. No screen capture or network."""

from __future__ import annotations
import math
from launch import ROOT as BASE
import numpy as np
import cv2

cv2.setNumThreads(1)
cv2.ocl.setUseOpenCL(False)


def session(model):
    import onnxruntime as ort

    opt = ort.SessionOptions()
    opt.intra_op_num_threads = 3
    opt.inter_op_num_threads = 1
    opt.add_session_config_entry("session.intra_op.allow_spinning", "0")
    opt.add_session_config_entry("session.inter_op.allow_spinning", "0")
    opt.enable_cpu_mem_arena = False
    opt.log_severity_level = 3
    return ort.InferenceSession(
        str(BASE / "assets" / model), opt, providers=["CPUExecutionProvider"]
    )


class Granite:
    """IBM's 97M R2 ONNX model; CLS, no task prefix, L2 normalisation."""

    def __init__(self):
        from tokenizers import Tokenizer

        self.tok = Tokenizer.from_file(str(BASE / "assets/granite/tokenizer.json"))
        self.tok.enable_truncation(max_length=160)
        self.tok.enable_padding(
            pad_id=self.tok.token_to_id("<|endoftext|>"), pad_token="<|endoftext|>"
        )
        self.net = session("granite/onnx/model_quint8_avx2.onnx")

    def embed(self, strings):
        if not strings:
            return np.empty((0, 384), np.float32)
        idx = sorted(range(len(strings)), key=lambda j: len(strings[j]))
        output = np.zeros((len(idx), 384), np.float32)
        for i in range(0, len(idx), 20):
            loc = idx[i : i + 20]
            data = self.tok.encode_batch([str(strings[j]) for j in loc])
            ids = np.array([x.ids for x in data], dtype=np.int64)
            mask = np.array([x.attention_mask for x in data], dtype=np.int64)
            hidden = self.net.run(None, {"input_ids": ids, "attention_mask": mask})[0][:, 0, :]
            output[loc] = hidden / np.maximum(1e-8, np.linalg.norm(hidden, axis=-1, keepdims=True))
        if not np.isfinite(output).all():
            raise RuntimeError("无法计算语义向量。")
        return output


class ScreenOCR:
    """PP-OCRv6 small DB detector and CTC recognizer on horizontal screen UI."""

    def __init__(self):
        self.detect = session("det/inference.onnx")
        self.read = session("rec/inference.onnx")
        import yaml

        cfg = yaml.safe_load((BASE / "assets/rec/inference.yml").read_bytes())
        self.chars = [""] + cfg["PostProcess"]["character_dict"] + [" "]
        assert len(self.chars) == self.read.get_outputs()[0].shape[-1]
        self.mean = np.array([0.485, 0.456, 0.406], np.float32)
        self.std = np.array([0.229, 0.224, 0.225], np.float32)
        self.reset()

    def reset(self):
        self.previous = None
        self.prev = []
        self.n_rec = self.n_hit = self.n_frames = 0

    def boxes(self, img):
        h, w = img.shape[:2]
        scale = min(1184 / max(h, w), 1.45)
        t, u = (max(32, round(side * scale / 32) * 32) for side in [h, w])
        small = cv2.resize(img, (u, t), interpolation=cv2.INTER_LINEAR)
        a = (small.astype(np.float32) / 255.0 - self.mean) / self.std
        prob = self.detect.run(None, {"x": a.transpose(2, 0, 1)[None]})[0][0, 0]
        mask = np.uint8(prob > 0.20)
        contours, _ = cv2.findContours(mask, cv2.RETR_LIST, cv2.CHAIN_APPROX_SIMPLE)
        result = []
        for contour in contours[:3000]:
            x, y, ww, hh = cv2.boundingRect(contour)
            if ww < 2 or hh < 3 or hh > t * 0.45 or (ww < 0.25 * hh and hh >= 30):
                continue
            stencil = np.zeros((hh, ww), np.uint8)
            cv2.drawContours(stencil, [contour], -1, 1, -1, offset=(-x, -y))
            if cv2.mean(prob[y : y + hh, x : x + ww], mask=stencil)[0] < 0.45:
                continue
            # The UI is axis aligned. Grow the rectangular box by the DB area/perimeter rule.
            r = max(1.7, ww * hh * 1.4 / (2 * (ww + hh)))
            l = max(0, round((x - r) * w / u))
            a = max(0, round((y - r) * h / t))
            right = min(w, round((x + ww + r) * w / u))
            b = min(h, round((y + hh + r) * h / t))
            if right - l >= 4 and b - a >= 5:
                result.append((l, a, right, b))
        result.sort(key=lambda p: ((p[1] + p[3]) // 14, p[0]))
        return result[:150]

    def decode(self, crops):
        if not crops:
            return []
        widths = [max(10, min(960, math.ceil(48 * a.shape[1] / a.shape[0]))) for a in crops]
        idx = sorted(range(len(crops)), key=widths.__getitem__)
        result = [None] * len(crops)
        i = 0
        while i < len(idx):
            j = i + 1
            while j < len(idx) and j - i < 6 and (j - i + 1) * widths[idx[j]] <= 850:
                j += 1
            sel = idx[i:j]
            W = max(48, math.ceil(widths[sel[-1]] / 16) * 16)
            data = np.zeros((len(sel), 3, 48, W), np.float32)
            for k, row in enumerate(sel):
                x = cv2.resize(crops[row], (widths[row], 48), interpolation=cv2.INTER_LINEAR)
                data[k, :, :, : widths[row]] = x.transpose(2, 0, 1).astype(np.float32) / 127.5 - 1
            scores = self.read.run(None, {"x": data})[0]
            ids = scores.argmax(-1)
            for k, row in enumerate(sel):
                phrase = []
                probs = []
                prev = -1
                for t, token in enumerate(ids[k]):
                    if token != prev and token:
                        phrase.append(self.chars[token])
                        probs.append(float(scores[k, t, token]))
                    prev = token
                result[row] = ("".join(phrase).strip(), round(sum(probs) / max(1, len(probs)), 3))
            i = j
        return result

    def scan(self, img):
        h, w = img.shape[:2]
        boxes = self.boxes(img)
        todo = []
        out = [None] * len(boxes)
        for i, box in enumerate(boxes):
            l, t, r, b = box
            if self.previous is not None and self.previous.shape == img.shape:
                # Reuse only when the corresponding rectangle and nearly all source pixels agree.
                old = next(
                    (
                        val
                        for prior, val in self.prev
                        if max(abs(x - y) for x, y in zip(box, prior)) <= 2
                    ),
                    None,
                )
                if old:
                    diff = cv2.absdiff(img[t:b, l:r], self.previous[t:b, l:r])
                    if np.count_nonzero(diff > 22) < max(2, diff.size * 0.0015):
                        out[i] = old
                        self.n_hit += 1
                        continue
            todo.append(i)
        preds = self.decode(
            [img[boxes[k][1] : boxes[k][3], boxes[k][0] : boxes[k][2]] for k in todo]
        )
        for i, x in zip(todo, preds):
            out[i] = x
        self.n_rec += len(todo)
        self.n_frames += 1
        self.previous = img.copy()
        self.prev = list(zip(boxes, out))
        rows = []
        for box, (text, prob) in self.prev:
            if not text or prob < 0.42:
                continue
            rows.append(
                dict(
                    text=text,
                    conf=prob,
                    b=[round(v / size, 5) for v, size in zip(box, (w, h, w, h))],
                )
            )
        return rows
