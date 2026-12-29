"""Sparse correspondences and deterministic planar alignment, in pixel coordinates."""

import math
import numpy as np
import cv2

cv2.setNumThreads(1)
cv2.ocl.setUseOpenCL(False)


def transform(x, H):
    z = np.column_stack([x, np.ones(len(x))]) @ H.T
    out = np.full(z[:, :2].shape, np.inf)
    return np.divide(z[:, :2], z[:, 2:], out=out, where=np.abs(z[:, 2:]) > 1e-9)


def normalize(x):
    center = x.mean(0)
    scale = math.sqrt(2) / max(np.linalg.norm(x - center, axis=1).mean(), 1e-9)
    T = np.array([[scale, 0, -center[0] * scale], [0, scale, -center[1] * scale], [0, 0, 1.0]])
    return (x - center) * scale, T


def estimate(p, q):
    p, A = normalize(p)
    q, B = normalize(q)
    x, y = p.T
    u, v = q.T
    o = np.ones(len(p))
    z = np.zeros(len(p))
    k = np.vstack(
        [
            np.stack([x, y, o, z, z, z, -u * x, -u * y, -u], 1),
            np.stack([z, z, z, x, y, o, -v * x, -v * y, -v], 1),
        ]
    )
    _, s, V = np.linalg.svd(k, full_matrices=len(p) == 4)
    if s[min(7, len(s) - 1)] < 1e-7:
        return None
    H = np.linalg.solve(B, V[-1].reshape(3, 3) @ A)
    if abs(H[2, 2]) < 1e-10 or abs(np.linalg.det(H)) < 1e-10:
        return None
    return H / H[2, 2]


def align(p, q):
    count = len(p)
    if count < 12:
        return None, np.zeros(count, bool)
    r = np.random.default_rng(4791)
    best = (0, -np.inf)
    saved = None
    for _ in range(2048):
        ix = r.choice(count, 4, replace=False)
        H = estimate(p[ix], q[ix])
        if H is None:
            continue
        err = np.linalg.norm(transform(p, H) - q, axis=1)
        mask = err <= 4
        if mask.sum() < max(best[0], 4):
            continue
        merit = (int(mask.sum()), -float(np.median(err[mask])))
        if merit > best:
            best = merit
            saved = mask
    if saved is None:
        return None, np.zeros(count, bool)
    for _ in range(3):
        if saved.sum() < 4:
            return None, saved
        H = estimate(p[saved], q[saved])
        if H is None:
            return None, saved
        saved = np.linalg.norm(transform(p, H) - q, axis=1) <= 4
    if saved.sum() < max(12, 0.30 * count):
        return None, saved
    return H, saved


def sift(image, limit=2048):
    h, w = image.shape[:2]
    scale = min(1, 1280 / max(w, h))
    data = cv2.cvtColor(image, cv2.COLOR_RGB2GRAY)
    if scale < 1:
        data = cv2.resize(
            data, (max(1, round(w * scale)), max(1, round(h * scale))), interpolation=cv2.INTER_AREA
        )
    features, values = cv2.SIFT_create(nfeatures=limit).detectAndCompute(data, None)
    if values is None:
        return np.empty((0, 2)), np.empty((0, 128), np.float32)
    xy = np.array([p.pt for p in features])
    return xy * [w / data.shape[1], h / data.shape[0]], values


def correspond(method, first, second):
    p, u = first
    q, v = second
    if min(len(u), len(v)) < 2:
        return p[:0], q[:0]
    if method == "xfeat":
        scores = u @ v.T
        a = np.arange(len(u))
        b = np.argmax(scores, axis=1)
        good = (np.argmax(scores, axis=0)[b] == a) & (scores[a, b] >= 0.82)
        return p[a[good]], q[b[good]]
    knn = cv2.BFMatcher(cv2.NORM_L2)

    def pairs(x, y):
        return {
            a.queryIdx: a.trainIdx
            for a, b in knn.knnMatch(x, y, k=2)
            if a.distance < 0.78 * b.distance
        }

    forward = pairs(u, v)
    backward = pairs(v, u)
    keep = np.array(
        [(i, j) for i, j in forward.items() if backward.get(j) == i], dtype=int
    ).reshape(-1, 2)
    return p[keep[:, 0]], q[keep[:, 1]]


def corners(size):
    w, h = size
    return np.array([[0.0, 0.0], [w, 0.0], [w, h], [0.0, h]])


def safe(matrix, size):
    if matrix is None or matrix.shape != (3, 3) or not np.all(np.isfinite(matrix)):
        return False
    if abs(np.linalg.det(matrix)) < 1.0e-12:
        return False
    z = corners(size) @ matrix[2, :2] + matrix[2, 2]
    return bool(min(z) > 0.001 or max(z) < -0.001)


def hull(xy):
    return cv2.convexHull(xy.astype("float32")).reshape(-1, 2)


def match(images, method):
    if method == "xfeat":
        from xfeat_net import SparseEncoder

        extract = SparseEncoder().extract
    else:
        extract = sift
    a, b = [extract(x) for x in images]
    p, q = correspond(method, a, b)
    H, mask = align(p, q)
    result = dict(
        method=method,
        points=[len(a[0]), len(b[0])],
        pairs=len(p),
        support=int(mask.sum()),
        matrix=None,
        matches=[],
        boundary=[],
        tracks=[],
        anchors=[],
    )
    if H is None or not safe(H, images[0].shape[1::-1]):
        result["reason"] = "没有足够的对应点支持同一个平面。请检查两张照片是否拍到同一处。"
        return result
    p, q = p[mask], q[mask]
    a, b = hull(p), hull(q)
    for region, img in zip((a, b), images):
        if cv2.contourArea(region) < img.shape[0] * img.shape[1] * 0.006:
            result["reason"] = "对应点过于集中。请手选四周的共同位置。"
            return result
    residual = np.linalg.norm(transform(p, H) - q, axis=1)
    result.update(
        matrix=H.tolist(),
        matches=np.hstack([p, q]).round(4).tolist(),
        boundary=a.astype("float64").round(4).tolist(),
        median_residual_px=round(float(np.median(residual)), 4),
    )
    return result


def locate(record, pt):
    if not record.get("matrix"):
        raise ValueError("还没有可靠的变换。")
    x, y = map(float, pt)
    (w, h), (W, H) = record["sizes"]
    if not (0 <= x < w and 0 <= y < h):
        raise ValueError("定位坐标超出第一张图。")
    q = transform([[x, y]], np.asarray(record["matrix"]))[0]
    inside = bool(0 <= q[0] < W and 0 <= q[1] < H)
    supported = cv2.pointPolygonTest(np.asarray(record["boundary"], np.float32), (x, y), False) >= 0
    return {
        "point": [x, y],
        "predicted_xy": q.round(4).tolist(),
        "inside_image": inside,
        "inside_support": supported,
    }
