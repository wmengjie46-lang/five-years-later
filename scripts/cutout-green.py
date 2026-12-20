"""把纯绿背景的角色图抠成透明底 PNG（SPEC 补充 v1.27）。

用法：python3 scripts/cutout-green.py 输入图 输出图 [输入图 输出图 ...]

- 所有图按同一个裁切框裁、缩到同样大小：同一套画布、人物位置对齐，阶段图和服装图可以直接换。
- 绿色多于红蓝的像素算背景（包括脚下偏暗的绿色阴影），边缘按“绿多少”渐变透明，并去掉绿色反光。
- 需要 Pillow 和 numpy。只处理用户自己提供的图；结果放进 public/ 后由前端按 assets/manifest.ts 加载。
"""
import sys

import numpy as np
from PIL import Image

# 原图 1500×2000，人物在中间。裁掉两边的空绿底（所有图用同一个框，保证对齐）。
SOURCE_SIZE = (1500, 2000)
CROP = (375, 135, 1125, 1800)
OUT_WIDTH = 450
# 绿比红蓝都多出这么多：<= SOLID 完全保留，>= CLEAR 完全透明，中间渐变
SOLID = 8
CLEAR = 30


def cutout(src, dst):
    image = Image.open(src).convert('RGB')
    if image.size != SOURCE_SIZE:
        image = image.resize(SOURCE_SIZE, Image.LANCZOS)
    image = image.crop(CROP)
    rgb = np.asarray(image).astype(np.float32)
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    excess = g - np.maximum(r, b)
    alpha = np.clip((CLEAR - excess) / (CLEAR - SOLID), 0, 1)
    # 去绿光：绿比红蓝都多的像素，把绿压到红蓝的平均
    spill = excess > 0
    g = np.where(spill, (r + b) / 2 + np.minimum(excess, 0), g)
    out = np.dstack([r, g, b, alpha * 255]).clip(0, 255).astype(np.uint8)
    result = Image.fromarray(out, 'RGBA')
    height = round(result.height * OUT_WIDTH / result.width)
    result.resize((OUT_WIDTH, height), Image.LANCZOS).save(dst, optimize=True)
    print(f'{src} -> {dst} ({OUT_WIDTH}x{height})')


if __name__ == '__main__':
    args = sys.argv[1:]
    if not args or len(args) % 2:
        sys.exit('用法：python3 scripts/cutout-green.py 输入图 输出图 [输入图 输出图 ...]')
    for i in range(0, len(args), 2):
        cutout(args[i], args[i + 1])
