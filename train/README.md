# How the AI was taught

A small network (1.4 million numbers, 5.8 MB) made and taught from nothing for this app. No ready-made model was used.

1. Download `face` (smiley face), `house`, `star`, `zigzag`, `mushroom` and the doodles in `sketch.py` from [Quick, Draw!](https://github.com/googlecreativelab/quickdraw-dataset) (simplified `.ndjson`, CC BY 4.0) into `qd/`.
2. `python sketch.py` splits the sketches into teach, build, check and sealed parts by their id.
3. `python gen.py 0 1500` (and 1, 2, 3) makes 6,000 teaching pages with `page.py`.
4. `python teach.py 4000` teaches the network on a normal processor. Add `look` to draw the answers on the pages first.
5. `python export.py net.pt` writes `read.onnx`.
6. `python check.py build 98 build` makes test pages. `samples.py` makes the four samples.

Needs Python with torch, numpy, opencv-python-headless, onnx and onnxruntime.
