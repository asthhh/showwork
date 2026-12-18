// ShowWork — a tiny convolutional network that runs in plain JavaScript.
// Mirrors train.py exactly: 3×(conv3x3 SAME + ReLU + maxpool2) → dense 128 → dense 18.
// Weights: little-endian float32 in model.bin, layout in model.json. No ML library.

export class CNN {
  constructor(meta, buffer) {
    this.classes = meta.classes;
    const f = new Float32Array(buffer);
    this.w = {};
    for (const l of meta.layout) {
      const n = l.shape.reduce((a, b) => a * b, 1);
      this.w[l.name] = { data: f.subarray(l.offset, l.offset + n), shape: l.shape };
    }
  }

  static async load(base = './model/') {
    const meta = await (await fetch(base + 'model.json')).json();
    const buf = await (await fetch(base + 'model.bin')).arrayBuffer();
    return new CNN(meta, buf);
  }

  // x: Float32Array(H*W*C) NHWC without batch; weights HWIO (3,3,cin,cout)
  static conv3(x, H, W, cin, wt, b) {
    const cout = b.length; const y = new Float32Array(H * W * cout);
    for (let i = 0; i < H; i++) for (let j = 0; j < W; j++) {
      const o = (i * W + j) * cout;
      for (let c = 0; c < cout; c++) y[o + c] = b[c];
      for (let di = -1; di <= 1; di++) {
        const ii = i + di; if (ii < 0 || ii >= H) continue;
        for (let dj = -1; dj <= 1; dj++) {
          const jj = j + dj; if (jj < 0 || jj >= W) continue;
          const xo = (ii * W + jj) * cin; const wo = ((di + 1) * 3 + (dj + 1)) * cin * cout;
          for (let ci = 0; ci < cin; ci++) {
            const xv = x[xo + ci]; if (xv === 0) continue;
            const wr = wo + ci * cout;
            for (let c = 0; c < cout; c++) y[o + c] += xv * wt[wr + c];
          }
        }
      }
    }
    for (let k = 0; k < y.length; k++) if (y[k] < 0) y[k] = 0; // ReLU
    return y;
  }

  static pool2(x, H, W, C) {
    const h = H >> 1, w = W >> 1; const y = new Float32Array(h * w * C);
    for (let i = 0; i < h; i++) for (let j = 0; j < w; j++) for (let c = 0; c < C; c++) {
      const a = x[((2 * i) * W + 2 * j) * C + c], b = x[((2 * i) * W + 2 * j + 1) * C + c];
      const d = x[((2 * i + 1) * W + 2 * j) * C + c], e = x[((2 * i + 1) * W + 2 * j + 1) * C + c];
      y[(i * w + j) * C + c] = Math.max(a, b, d, e);
    }
    return y;
  }

  static dense(x, wt, b, relu) {
    const nin = x.length, nout = b.length; const y = new Float32Array(nout);
    for (let o = 0; o < nout; o++) y[o] = b[o];
    for (let i = 0; i < nin; i++) { const xv = x[i]; if (xv === 0) continue; const r = i * nout; for (let o = 0; o < nout; o++) y[o] += xv * wt[r + o]; }
    if (relu) for (let o = 0; o < nout; o++) if (y[o] < 0) y[o] = 0;
    return y;
  }

  // img: Float32Array(32*32) in [0,1] -> probabilities
  predict(img) {
    const W = this.w;
    let x = CNN.conv3(img, 32, 32, 1, W['c1.w'].data, W['c1.b'].data); x = CNN.pool2(x, 32, 32, 16);
    x = CNN.conv3(x, 16, 16, 16, W['c2.w'].data, W['c2.b'].data); x = CNN.pool2(x, 16, 16, 32);
    x = CNN.conv3(x, 8, 8, 32, W['c3.w'].data, W['c3.b'].data); x = CNN.pool2(x, 8, 8, 64);
    x = CNN.dense(x, W['d1.w'].data, W['d1.b'].data, true);
    const z = CNN.dense(x, W['d2.w'].data, W['d2.b'].data, false);
    let m = -Infinity; for (const v of z) m = Math.max(m, v);
    let s = 0; const p = new Float32Array(z.length); for (let i = 0; i < z.length; i++) { p[i] = Math.exp(z[i] - m); s += p[i]; }
    for (let i = 0; i < p.length; i++) p[i] /= s;
    return p;
  }
}

// Draw a group of strokes exactly like the training data (gen_data.py: render):
// normalise the centre-line to a 24 px box inside 32×32, stamp a round pen of
// radius 1.2 px on a 4× supersampled grid, then box-filter down.
export function rasterize(strokes, r = 1.2) {
  const S = 32, BOX = 24, SUP = 4, G = S * SUP;
  let mnx = Infinity, mny = Infinity, mxx = -Infinity, mxy = -Infinity;
  for (const s of strokes) for (const p of s) { mnx = Math.min(mnx, p[0]); mny = Math.min(mny, p[1]); mxx = Math.max(mxx, p[0]); mxy = Math.max(mxy, p[1]); }
  const ext = Math.max(mxx - mnx, mxy - mny, 1e-6); const sc = BOX / ext;
  const cx = (mnx + mxx) / 2, cy = (mny + mxy) / 2;
  const hi = new Uint8Array(G * G); const rr = Math.max(1, Math.round(r * SUP)); const r2 = rr * rr;
  const stamp = (x, y) => {
    const X = Math.round(x), Y = Math.round(y);
    for (let dy = -rr; dy <= rr; dy++) { const yy = Y + dy; if (yy < 0 || yy >= G) continue; for (let dx = -rr; dx <= rr; dx++) { const xx = X + dx; if (xx < 0 || xx >= G || dx * dx + dy * dy > r2) continue; hi[yy * G + xx] = 1; } }
  };
  for (const s of strokes) {
    const pts = s.map((p) => [((p[0] - cx) * sc + S / 2) * SUP, ((p[1] - cy) * sc + S / 2) * SUP]);
    if (pts.length === 1) stamp(pts[0][0], pts[0][1]);
    for (let k = 1; k < pts.length; k++) {
      const [x0, y0] = pts[k - 1], [x1, y1] = pts[k];
      const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0)));
      for (let t = 0; t <= n; t++) stamp(x0 + ((x1 - x0) * t) / n, y0 + ((y1 - y0) * t) / n);
    }
  }
  const img = new Float32Array(S * S);
  for (let i = 0; i < S; i++) for (let j = 0; j < S; j++) {
    let a = 0; for (let di = 0; di < SUP; di++) for (let dj = 0; dj < SUP; dj++) a += hi[(i * SUP + di) * G + j * SUP + dj];
    img[i * S + j] = a / (SUP * SUP);
  }
  return img;
}
