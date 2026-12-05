#!/usr/bin/env python3
"""Makes the overview thumbnails: assets/photos/thumb/<slug>.jpg, 600x450 (4:3 centre crop).
Run after adding or changing a hero photo:  python3 tools/thumbs.py   (needs Pillow)"""
import glob, os
from PIL import Image, ImageOps
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
out = os.path.join(root, 'assets/photos/thumb'); os.makedirs(out, exist_ok=True)
for f in sorted(glob.glob(os.path.join(root, 'assets/photos/*.jpg'))):
    dst = os.path.join(out, os.path.basename(f))
    if os.path.exists(dst) and os.path.getmtime(dst) >= os.path.getmtime(f): continue
    im = ImageOps.fit(ImageOps.exif_transpose(Image.open(f)).convert('RGB'), (600, 450), Image.LANCZOS)
    im.save(dst, quality=72, optimize=True, progressive=True)
    print('thumb', os.path.basename(f), os.path.getsize(dst) // 1024, 'KB')
