# Apartment picture

`src/components/apartment.tsx` shows a 3D model rendered with Blender. To change it:

```
uv venv --python 3.13 .venv-design && uv pip install --python .venv-design/bin/python bpy==5.3.1 pillow
mkdir -p /tmp/renders
.venv-design/bin/python design/apartment.py /tmp/renders 1 48 ,k,b,d,l   # about 10 minutes on 4 cores
.venv-design/bin/python design/pack.py /tmp/renders src/assets/apartment
```

In the list `,k,b,d,l` the empty first entry is the messy apartment; `k`, `b`, `d` and `l` each clean one room. For a quick draft use a scale of `0.5`.
The colours are the ones in `src/app/globals.css`.
