"""Train the ShowWork symbol CNN with JAX and export weights for the browser.

Architecture (157k params):
  conv3x3(16)-relu-maxpool2 -> conv3x3(32)-relu-maxpool2 -> conv3x3(64)-relu-maxpool2
  -> dense(128)-relu -> dropout(0.3) -> dense(18)
'SAME' padding, NHWC. The browser engine (js/cnn.js) mirrors this exactly.
"""
import json, time, struct
import numpy as np
import jax, jax.numpy as jnp
import optax

CLASSES = list("0123456789xy+-=()/")
NC = len(CLASSES)
key = jax.random.PRNGKey(42)

tr = np.load('data_train.npz'); te = np.load('data_test.npz')
Xtr = tr['x'].astype(np.float32)[..., None] / 255.0; Ytr = tr['y']
Xte = te['x'].astype(np.float32)[..., None] / 255.0; Yte = te['y']; Ste = te['src']
print('train', Xtr.shape, 'test', Xte.shape)


def init(key):
    ks = jax.random.split(key, 5)
    def conv(k, cin, cout):
        return {'w': jax.random.normal(k, (3, 3, cin, cout)) * np.sqrt(2 / (9 * cin)),
                'b': jnp.zeros(cout)}
    def dense(k, nin, nout):
        return {'w': jax.random.normal(k, (nin, nout)) * np.sqrt(2 / nin), 'b': jnp.zeros(nout)}
    return {'c1': conv(ks[0], 1, 16), 'c2': conv(ks[1], 16, 32), 'c3': conv(ks[2], 32, 64),
            'd1': dense(ks[3], 4 * 4 * 64, 128), 'd2': dense(ks[4], 128, NC)}


def conv2d(x, p):
    y = jax.lax.conv_general_dilated(x, p['w'], (1, 1), 'SAME',
                                     dimension_numbers=('NHWC', 'HWIO', 'NHWC'))
    return y + p['b']


def pool(x):
    return jax.lax.reduce_window(x, -jnp.inf, jax.lax.max, (1, 2, 2, 1), (1, 2, 2, 1), 'VALID')


def forward(params, x, train=False, key=None):
    x = pool(jax.nn.relu(conv2d(x, params['c1'])))
    x = pool(jax.nn.relu(conv2d(x, params['c2'])))
    x = pool(jax.nn.relu(conv2d(x, params['c3'])))
    x = x.reshape(x.shape[0], -1)
    x = jax.nn.relu(x @ params['d1']['w'] + params['d1']['b'])
    if train:
        keep = jax.random.bernoulli(key, 0.7, x.shape)
        x = jnp.where(keep, x / 0.7, 0)
    return x @ params['d2']['w'] + params['d2']['b']


def loss_fn(params, x, y, key):
    logits = forward(params, x, True, key)
    # label smoothing keeps confidences calibrated (we show them to students)
    oh = jax.nn.one_hot(y, NC) * 0.95 + 0.05 / NC
    return -jnp.mean(jnp.sum(oh * jax.nn.log_softmax(logits), -1))


EPOCHS = 14; BS = 256
steps = EPOCHS * (len(Xtr) // BS)
sched = optax.cosine_onecycle_schedule(steps, 3e-3)
opt = optax.adamw(sched, weight_decay=1e-4)
params = init(key); state = opt.init(params)


@jax.jit
def step(params, state, x, y, key):
    l, g = jax.value_and_grad(loss_fn)(params, x, y, key)
    u, state = opt.update(g, state, params)
    return optax.apply_updates(params, u), state, l


@jax.jit
def predict(params, x):
    return jax.nn.softmax(forward(params, x))


def shift_batch(x, rs):
    # random +-1 px translation (centering in the app is not pixel-exact)
    dx, dy = rs.integers(-1, 2, 2)
    return np.roll(np.roll(x, dx, 2), dy, 1)


rs = np.random.default_rng(1)
t0 = time.time()
for ep in range(EPOCHS):
    perm = rs.permutation(len(Xtr)); tot = 0
    for i in range(len(Xtr) // BS):
        idx = perm[i * BS:(i + 1) * BS]
        key, sk = jax.random.split(key)
        params, state, l = step(params, state, shift_batch(Xtr[idx], rs), Ytr[idx], sk)
        tot += float(l)
    P = np.concatenate([np.array(predict(params, Xte[i:i + 1024])) for i in range(0, len(Xte), 1024)])
    acc = (P.argmax(1) == Yte).mean()
    print(f'epoch {ep+1:2d} loss {tot/(len(Xtr)//BS):.4f} test acc {acc*100:.2f}%  {time.time()-t0:.0f}s', flush=True)

P = np.concatenate([np.array(predict(params, Xte[i:i + 1024])) for i in range(0, len(Xte), 1024)])
pred = P.argmax(1)
report = {'classes': CLASSES, 'n_test': int(len(Yte)), 'n_train': int(len(Ytr)),
          'accuracy': float((pred == Yte).mean()), 'by_source': {}, 'by_class': {},
          'confusion': np.zeros((NC, NC), int).tolist()}
for s in np.unique(Ste):
    m = Ste == s
    report['by_source'][str(s)] = {'n': int(m.sum()), 'accuracy': float((pred[m] == Yte[m]).mean())}
conf = np.zeros((NC, NC), int)
for a, b in zip(Yte, pred):
    conf[a, b] += 1
report['confusion'] = conf.tolist()
for c in range(NC):
    m = Yte == c
    report['by_class'][CLASSES[c]] = float((pred[m] == c).mean())
# calibration: expected calibration error (10 bins)
conf_p = P.max(1); correct = pred == Yte; ece = 0
bins = []
for lo in np.linspace(0, 1, 11)[:-1]:
    m = (conf_p > lo) & (conf_p <= lo + 0.1)
    if m.sum():
        ece += m.mean() * abs(conf_p[m].mean() - correct[m].mean())
        bins.append([float(lo), int(m.sum()), float(conf_p[m].mean()), float(correct[m].mean())])
report['ece'] = float(ece); report['calibration_bins'] = bins
print(json.dumps({k: report[k] for k in ['accuracy', 'by_source', 'by_class', 'ece']}, indent=1))

# ---- export weights: little-endian float32, fixed order ----
order = ['c1', 'c2', 'c3', 'd1', 'd2']
blob = b''; layout = []
for name in order:
    for part in ['w', 'b']:
        a = np.asarray(params[name][part], np.float32)
        layout.append({'name': f'{name}.{part}', 'shape': list(a.shape), 'offset': len(blob) // 4})
        blob += a.astype('<f4').tobytes()
open('model.bin', 'wb').write(blob)
json.dump({'classes': CLASSES, 'input': [32, 32, 1], 'layout': layout,
           'params': int(len(blob) // 4)}, open('model.json', 'w'), indent=1)
json.dump(report, open('eval.json', 'w'))
# parity fixture for the JS engine test
idx = np.random.default_rng(3).choice(len(Xte), 24, replace=False)
json.dump({'x': [Xte[i, ..., 0].round(5).tolist() for i in idx],
           'p': [P[i].tolist() for i in idx]}, open('parity.json', 'w'))
print('params', len(blob) // 4, 'bytes', len(blob))
