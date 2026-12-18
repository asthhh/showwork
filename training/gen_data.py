"""Generate training / test data for the ShowWork symbol classifier.

Every source is reduced to a *centre-line* (skeleton) point cloud, then
augmented and re-drawn with a round pen of random width, exactly the way the
browser renders a student's strokes (see js/recognizer.js: renderGroup).

Sources
  * 40 handwriting fonts (npm @fontsource, OFL)  -> skeletonised glyphs
  * MNIST digits (npm 'mnist', 10k real handwritten digits) -> skeletonised
  * Hershey single-stroke fonts (pip HersheyFonts) -> native pen strokes

Split is by *source*: held-out fonts / Hershey faces / MNIST writers never seen
in training, so test accuracy measures generalisation to new handwriting.
"""
import glob, json, sys, os
import numpy as np, cv2
from PIL import Image, ImageDraw, ImageFont
from skimage.morphology import skeletonize
from HersheyFonts import HersheyFonts

CLASSES = list("0123456789xy+-=()/")
CI = {c: i for i, c in enumerate(CLASSES)}
S = 32            # output size
BOX = 24          # long side of the normalised symbol
SUP = 4           # supersampling for antialiasing
rng = np.random.default_rng(0)

FONT_DIR = 'npm/node_modules/@fontsource'
FONTS = sorted(glob.glob(f'{FONT_DIR}/*/files/*-latin-400-normal.woff'))
FONT_NAMES = [f.split('/')[-3] for f in FONTS]
TEST_FONTS = {'caveat', 'indie-flower', 'kalam', 'schoolbell', 'reenie-beanie',
              'nothing-you-could-do', 'mali', 'sedgwick-ave'}
HERSHEY_TRAIN = ['futural', 'futuram', 'cursive', 'scripts', 'rowmans']
HERSHEY_TEST = ['scriptc', 'timesi']


def skeleton_points(mask):
    sk = skeletonize(mask > 0)
    ys, xs = np.nonzero(sk)
    return np.stack([xs, ys], 1).astype(np.float32)


def font_glyph(path, ch):
    font = ImageFont.truetype(path, 140)
    im = Image.new('L', (320, 320), 0)
    d = ImageDraw.Draw(im)
    d.text((60, 40), ch, font=font, fill=255)
    a = np.array(im)
    if ch == '-':
        pass
    if a.max() == 0:
        return None
    a = (a > 110).astype(np.uint8)
    return skeleton_points(a)


def mnist_digits():
    out = {}
    for dg in range(10):
        d = json.load(open(f'npm/node_modules/mnist/src/digits/{dg}.json'))['data']
        a = np.array(d, np.float32).reshape(-1, 28, 28)
        out[dg] = a
    return out


def hershey_glyph(font, ch):
    h = HersheyFonts(); h.load_default_font(font)
    h.normalize_rendering(100)
    strokes = [np.array(s, np.float32) for s in h.strokes_for_text(ch)]
    pts = []
    for s in strokes:
        s = s.copy(); s[:, 1] = -s[:, 1]
        for a, b in zip(s[:-1], s[1:]):
            n = max(2, int(np.linalg.norm(b - a) / 1.0))
            t = np.linspace(0, 1, n)[:, None]
            pts.append(a + (b - a) * t)
    if not pts:
        return None
    return np.concatenate(pts)


def augment(p, strong=True):
    p = p - p.mean(0)
    sc = np.ptp(p, 0).max() + 1e-6
    p = p / sc
    ang = rng.normal(0, 0.10 if strong else 0.05)
    sh = rng.normal(0, 0.18 if strong else 0.08)
    sx = np.exp(rng.normal(0, 0.12)); sy = np.exp(rng.normal(0, 0.12))
    A = np.array([[np.cos(ang), -np.sin(ang)], [np.sin(ang), np.cos(ang)]]) @ \
        np.array([[1, sh], [0, 1]]) @ np.diag([sx, sy])
    p = p @ A.T
    if strong:  # smooth elastic warp
        k = rng.normal(0, 0.035, (2, 2, 2))
        f = rng.uniform(1.5, 3.5)
        dx = k[0, 0, 0] * np.sin(f * p[:, 1] + k[0, 1, 0] * 10) + k[0, 0, 1] * np.sin(f * p[:, 0])
        dy = k[1, 0, 0] * np.sin(f * p[:, 0] + k[1, 1, 0] * 10) + k[1, 0, 1] * np.sin(f * p[:, 1])
        p = p + np.stack([dx, dy], 1)
    return p


def render(p, r=None):
    """Normalise a point cloud to the 24 px box and draw with a round pen."""
    if r is None:
        r = rng.uniform(0.85, 1.6)
    mn, mx = p.min(0), p.max(0)
    ext = np.maximum(mx - mn, 1e-6)
    scale = BOX / ext.max()
    q = (p - (mn + mx) / 2) * scale + S / 2
    q = q * SUP
    img = np.zeros((S * SUP, S * SUP), np.uint8)
    rr = max(1, int(round(r * SUP)))
    for x, y in q.astype(np.int32):
        cv2.circle(img, (int(x), int(y)), rr, 255, -1, lineType=cv2.LINE_8)
    return cv2.resize(img, (S, S), interpolation=cv2.INTER_AREA)


def main():
    base = {'train': [], 'test': []}  # (points, class, source)
    for path, name in zip(FONTS, FONT_NAMES):
        split = 'test' if name in TEST_FONTS else 'train'
        for ch in CLASSES:
            g = font_glyph(path, ch)
            if g is not None and len(g) > 3:
                base[split].append((g, CI[ch], 'font:' + name))
    for f in HERSHEY_TRAIN + HERSHEY_TEST:
        split = 'test' if f in HERSHEY_TEST else 'train'
        for ch in CLASSES:
            g = hershey_glyph(f, ch)
            if g is not None:
                base[split].append((g, CI[ch], 'hershey:' + f))
    print('base glyphs', {k: len(v) for k, v in base.items()})

    X = {'train': [], 'test': []}; Y = {'train': [], 'test': []}; SRC = {'train': [], 'test': []}
    # fonts + hershey: many augmented copies per base glyph
    per = {'train': 260, 'test': 40}
    for split in base:
        for g, c, src in base[split]:
            reps = per[split] * (2 if src.startswith('hershey') else 1)
            if c < 10:
                reps //= 2        # digits also get MNIST
            for _ in range(reps):
                X[split].append(render(augment(g, strong=(split == 'train'))))
                Y[split].append(c); SRC[split].append(src.split(':')[0])
    # MNIST: first 80 % of each digit train, rest test
    mn = mnist_digits()
    for dg, arr in mn.items():
        n = len(arr); cut = int(n * 0.8)
        for i, a in enumerate(arr):
            split = 'train' if i < cut else 'test'
            big = cv2.resize(a, (112, 112), interpolation=cv2.INTER_LINEAR)
            pts = skeleton_points((big > 0.45).astype(np.uint8))
            if len(pts) < 5:
                continue
            reps = 3 if split == 'train' else 1
            for _ in range(reps):
                X[split].append(render(augment(pts, strong=(split == 'train'))))
                Y[split].append(dg); SRC[split].append('mnist')
    for split in X:
        x = np.stack(X[split]); y = np.array(Y[split], np.int32)
        np.savez_compressed(f'data_{split}.npz', x=x, y=y, src=np.array(SRC[split]))
        print(split, x.shape, np.bincount(y, minlength=len(CLASSES)))
    # contact sheet for a visual check
    xs = np.load('data_train.npz')['x']; ys = np.load('data_train.npz')['y']
    rows = []
    for c in range(len(CLASSES)):
        idx = rng.choice(np.nonzero(ys == c)[0], 16, replace=False)
        rows.append(np.concatenate([xs[i] for i in idx], 1))
    cv2.imwrite('sheet_train.png', 255 - np.concatenate(rows, 0))
    xs = np.load('data_test.npz')['x']; ys = np.load('data_test.npz')['y']
    rows = []
    for c in range(len(CLASSES)):
        idx = rng.choice(np.nonzero(ys == c)[0], 16, replace=False)
        rows.append(np.concatenate([xs[i] for i in idx], 1))
    cv2.imwrite('sheet_test.png', 255 - np.concatenate(rows, 0))


if __name__ == '__main__':
    main()
