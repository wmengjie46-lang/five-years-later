"""大J 形象素材（SPEC 补充 v1.29）：把用户给的图整理成同一张画布的透明 PNG。

用法：python3 scripts/make-dj-assets.py 服装总图（纯绿底，5 列 × 2 行）

- 服装：从总图里按格子切出 10 套，抠掉绿底 → public/wardrobe/outfit-{id}.png
- 默认形象和动作：用 public/dj/ 里已经是透明底的大J（站、挥手、走、趴、侧面）→ public/story/*.png
- 表情包：public/dj/ 的脸部特写 → public/stickers/*.png
- 所有全身图放在同一张 400×600 的画布上，脚底对齐、水平居中；同一组图用同一个缩放比例，换衣服时人物不跳。
需要 Pillow 和 numpy。
"""
import sys

import numpy as np
from PIL import Image, ImageFilter

CANVAS = (400, 600)
FOOT_Y = 588          # 脚底在画布上的位置
FIGURE_HEIGHT = 560   # 穿服装的大J在画布上的高度
# 默认形象（棒球服）原图的头身比和服装图不同：缩小一点，换衣服时头的大小差不多
DEFAULT_SCALE = 0.84
SOLID, CLEAR = 8, 30  # 绿比红蓝多出多少：<= SOLID 保留，>= CLEAR 透明

OUTFITS = ['ski', 'raincoat', 'pajamas', 'overalls', 'uniform', 'cardigan', 'puffer', 'smock', 'hoodie', 'linen']
POSES = {'stage1-base': 'stand', 'stage3-happy': 'wave', 'stage3-focus': 'stand', 'stage3-tired': 'lie',
         'pose-wave': 'wave', 'pose-walk': 'walk', 'pose-lie': 'lie', 'pose-side': 'side'}
STICKERS = {'happy': 'face-laugh', 'think': 'face-think', 'sleepy': 'face-sleep', 'hi': 'wave', 'lazy': 'lie'}


def key_green(image):
    rgb = np.asarray(image.convert('RGB')).astype(np.float32)
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    excess = g - np.maximum(r, b)
    alpha = np.clip((CLEAR - excess) / (CLEAR - SOLID), 0, 1)
    g = np.where(excess > 0, (r + b) / 2, g)
    out = Image.fromarray(np.dstack([r, g, b, alpha * 255]).clip(0, 255).astype(np.uint8), 'RGBA')
    # 边缘往里收 1 像素：去掉头发边上一圈混了绿底的暗边
    out.putalpha(out.getchannel('A').filter(ImageFilter.MinFilter(3)))
    return out


def trim(image):
    box = image.getchannel('A').point(lambda a: 255 if a > 24 else 0).getbbox()
    return image.crop(box)


def place(figure, scale):
    """按 scale 缩放，放到画布上：脚底对齐、水平居中；太宽就再缩到放得下。"""
    w, h = round(figure.width * scale), round(figure.height * scale)
    if w > CANVAS[0] - 8:
        h, w = round(h * (CANVAS[0] - 8) / w), CANVAS[0] - 8
    canvas = Image.new('RGBA', CANVAS, (0, 0, 0, 0))
    canvas.alpha_composite(figure.resize((w, h), Image.LANCZOS), ((CANVAS[0] - w) // 2, FOOT_Y - h))
    return canvas


def outfits(sheet_path):
    sheet = Image.open(sheet_path).convert('RGB')
    keyed = key_green(sheet)
    cols, rows = 5, 2
    cw, ch = sheet.width / cols, sheet.height / rows
    figures = [trim(keyed.crop((round(c * cw), round(r * ch), round((c + 1) * cw), round((r + 1) * ch)))) for r in range(rows) for c in range(cols)]
    # 同一个缩放比例：最高的那套放到 FIGURE_HEIGHT，其余按原比例
    scale = FIGURE_HEIGHT / max(f.height for f in figures)
    for outfit_id, figure in zip(OUTFITS, figures):
        place(figure, scale).save(f'public/wardrobe/outfit-{outfit_id}.png', optimize=True)
        print('outfit', outfit_id, figure.size)


def poses():
    stand = trim(Image.open('public/dj/stand.webp').convert('RGBA'))
    scale = FIGURE_HEIGHT * DEFAULT_SCALE / stand.height
    for name, src in POSES.items():
        figure = trim(Image.open(f'public/dj/{src}.webp').convert('RGBA'))
        place(figure, scale).save(f'public/story/{name}.png', optimize=True)
        print('pose', name, src)


def stickers():
    for sticker_id, src in STICKERS.items():
        face = trim(Image.open(f'public/dj/{src}.webp').convert('RGBA'))
        side = max(face.size)
        square = Image.new('RGBA', (side, side), (0, 0, 0, 0))
        square.alpha_composite(face, ((side - face.width) // 2, side - face.height))
        square.resize((220, 220), Image.LANCZOS).save(f'public/stickers/{sticker_id}.png', optimize=True)
        print('sticker', sticker_id, src)


if __name__ == '__main__':
    if len(sys.argv) != 2:
        sys.exit('用法：python3 scripts/make-dj-assets.py 服装总图')
    outfits(sys.argv[1])
    poses()
    stickers()
