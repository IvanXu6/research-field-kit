"""Sparse inference adapter for the pinned XFeat checkpoint, CPU only.

This functional evaluator reads the published parameter names and uses
the checkpoint to select convolution widths. No hub loader or model source
is downloaded or executed. See SOURCES.md for the architecture and weights.
"""

from launch import ROOT, assets


class SparseEncoder:
    def __init__(self):
        assets()
        import torch

        self.t = torch
        self.f = torch.nn.functional
        torch.set_num_threads(3)
        self.w = torch.load(ROOT / "assets/xfeat.pt", map_location="cpu", weights_only=True)

    def _filter(self, x, key, stride=1):
        kernel = self.w[key + ".weight"]
        return self.f.conv2d(x, kernel, self.w.get(key + ".bias"), stride, kernel.size(-1) // 2)

    def _stage(self, x, label, strides, project=False):
        for n, s in enumerate(strides):
            path = f"{label}.{n}.layer."
            x = self._filter(x, path + "0", s)
            x = self.f.batch_norm(
                x, self.w[path + "1.running_mean"], self.w[path + "1.running_var"]
            )
            x = x.relu()
        if project:
            x = self._filter(x, f"{label}.{len(strides)}")
        return x

    def forward(self, batch):
        f = self.f
        gray = f.instance_norm(batch.mean(1, keepdim=True))
        skip = self._filter(f.avg_pool2d(gray, 4), "skip1.1")
        stem = self._stage(gray, "block1", (1, 2, 1, 2))
        level = self._stage(stem + skip, "block2", (1, 1))
        pyramid = []
        for block, strides in [(3, (2, 1, 1)), (4, (2, 1, 1)), (5, (2, 1, 1, 1))]:
            level = self._stage(level, f"block{block}", strides)
            pyramid.append(level)
        merged = pyramid[0]
        for feat in pyramid[1:]:
            merged = merged + f.interpolate(
                feat, size=merged.shape[-2:], mode="bilinear", align_corners=False
            )
        desc = self._stage(merged, "block_fusion", (1, 1), True)
        strength = self._stage(desc, "heatmap_head", (1, 1), True).sigmoid()
        logits = self._stage(f.pixel_unshuffle(gray, 8), "keypoint_head", (1, 1, 1), True)
        return desc, logits, strength

    def extract(self, image, limit=2048):
        import numpy as np

        t, f = self.t, self.f
        with t.inference_mode():
            h, w = image.shape[:2]
            scale = min(1, 1280 / max(w, h))
            W, H = [max(32, int(v * scale) // 32 * 32) for v in (w, h)]
            x = t.from_numpy(image).permute(2, 0, 1)[None].float()
            x = f.interpolate(x, (H, W), mode="bilinear", align_corners=False)
            maps, logits, confidence = self.forward(x)
            heat = f.pixel_shuffle(t.softmax(logits, 1)[:, :64], 8)
            pick = (heat == f.max_pool2d(heat, 5, 1, 2)) & (heat > 0.05)
            pts = pick[0, 0].nonzero().flip(1)
            pts = pts[(pts != 0).any(1)]
            if not len(pts):
                return np.empty((0, 2)), np.empty((0, 64), np.float32)

            def query(z, p, mode):
                g = (p / t.tensor([W - 1, H - 1]) * 2 - 1)[None, :, None, :]
                return f.grid_sample(z, g, mode=mode, align_corners=False)[0, :, :, 0].T

            score = (query(heat, pts, "nearest") * query(confidence, pts, "bilinear")).flatten()
            idx = t.argsort(score, descending=True)[:limit]
            pts = pts[idx[score[idx] > 0]]
            desc = f.normalize(query(f.normalize(maps, dim=1), pts, "bicubic"), dim=1)
            points = (pts * t.tensor([w / W, h / H])).numpy().astype(np.float64)
            return points, desc.numpy()
