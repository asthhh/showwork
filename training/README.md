# Reproducing the handwriting model

Everything runs on a CPU (about 25 minutes on 2 cores).

```bash
# 1. data sources (all from package registries)
mkdir npm && cd npm && npm init -y && npm i mnist @fontsource/{caveat,indie-flower,patrick-hand,shadows-into-light,kalam,gloria-hallelujah,nanum-pen-script,reenie-beanie,just-another-hand,covered-by-your-grace,architects-daughter,gochi-hand,schoolbell,handlee,coming-soon,sue-ellen-francisco,waiting-for-the-sunrise,la-belle-aurore,dawning-of-a-new-day,zeyada,cedarville-cursive,nothing-you-could-do,over-the-rainbow,homemade-apple,rock-salt,permanent-marker,delius,short-stack,itim,mali,caveat-brush,kristi,loved-by-the-king,the-girl-next-door,annie-use-your-telescope,swanky-and-moo-moo,give-you-glory,sedgwick-ave,nanum-brush-script,pangolin} && cd ..
pip install "jax[cpu]" optax scikit-image opencv-python-headless HersheyFonts pillow

# 2. render the training and held-out test sets (split by source)
python gen_data.py          # -> data_train.npz, data_test.npz, contact sheets

# 3. train and export
python train.py             # -> model.bin, model.json, eval.json, parity.json
cp model.bin model.json eval.json parity.json ../model/
```

`gen_data.py` reduces every source to a centre line and redraws it with a round pen, exactly like
`js/cnn.js → rasterize()` draws a student's strokes in the browser. `parity.json` lets
`tests/` and the Model page check that the JavaScript network matches JAX.
