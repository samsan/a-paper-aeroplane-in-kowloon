#!/usr/bin/env python3
"""Shop signs -> assets/signs.webp: 32 upright tiles (256x512) and 24 boards (512x128), generic trades and invented names only.

usage: make_signs.py assets       (needs the fonts Noto Sans CJK and Noto Serif CJK)
"""
import glob, random, sys
from PIL import Image, ImageDraw, ImageFilter, ImageFont
fonts = [f for p in ('NotoSansCJK-Black', 'NotoSansCJK-Bold', 'NotoSerifCJK-Black', 'NotoSerifCJK-Bold') for f in glob.glob(f'/usr/share/fonts/**/{p}*', recursive=True)]
rng = random.Random(8); HK = 3                               # index 3 of the collections is the Hong Kong form
font = lambda size: ImageFont.truetype(rng.choice(fonts), size, index=HK)
INK = [((236, 232, 218), (176, 28, 24)), ((178, 26, 24), (240, 226, 170)), ((232, 230, 220), (22, 70, 46)), ((24, 74, 52), (238, 232, 206)),
  ((236, 230, 206), (24, 44, 110)), ((24, 46, 104), (240, 238, 226)), ((214, 170, 40), (150, 22, 20)), ((240, 238, 230), (30, 30, 30))]
WEIGHT = [8, 1.4, 1.5, 1, 1.2, .8, 1.4, 9]                   # on the photographs most signs are white, lettered in black or red
UP = ['牙科', '鑲牙', '牙醫', '診所', '跌打', '西醫', '內科', '涼茶', '冰室', '麵家', '士多', '理髮', '洗衣', '補鞋', '中藥', '針灸', '魚蛋', '燒臘', '五金', '電器', '裁縫', '髮廊', '米店', '茶樓', '粥麵', '鐘錶', '照相', '旅社', '玩具', '塑膠', '印刷', '皮具']
BOARD = ['永發牙科', '大光牙科診所', '新興麵家', '東昌五金', '金龍冰室', '祥記士多', '南方跌打', '華光電器', '順利洗衣', '福星燒臘', '安康診所', '明珠髮廊', '興隆塑膠廠', '和平藥房', '美味魚蛋', '德昌皮具', '光明照相', '同樂茶樓', '百合裁縫', '泰來米店', '長城印刷', '喜來粥麵', '快捷補鞋', '美麗鑲牙']
sheet = Image.new('RGB', (2048, 2816), (90, 88, 80))
def put(x, y, w, h, text, upright):
    back, ink = rng.choices(INK, WEIGHT)[0]; t = Image.new('RGB', (w, h), back); d = ImageDraw.Draw(t); m = 10
    d.rectangle([m, m, w-m, h-m], outline=ink, width=4)
    if upright:
        size = min(190, (h-50)//len(text)-6); f = font(size)
        for k, c in enumerate(text): d.text((w/2, 34+size*.5+k*(size+10)), c, font=f, fill=ink, anchor='mm')
        d.text((w/2, h-42), rng.choice('123456')+'樓', font=font(44), fill=ink, anchor='mm')
    else:
        d.text((w/2, h/2-2), text, font=font(min(96, (w-40)//len(text))), fill=ink, anchor='mm')
    # sun-faded, dirty
    noise = Image.effect_noise((w//40, h//40), 70).resize((w, h), Image.BICUBIC).convert('L'); grime = Image.new('RGB', (w, h), (86, 74, 56))
    t = Image.composite(t, grime, noise.point(lambda v: min(255, 170+int(v*.6)))); t = Image.blend(t, Image.new('RGB', (w, h), (150, 146, 132)), rng.uniform(.05, .3))
    sheet.paste(t.filter(ImageFilter.GaussianBlur(.6)), (x, y))
for i, t in enumerate(UP): put(i % 8*256, i//8*512, 256, 512, t, True)
for i, t in enumerate(BOARD): put(i % 4*512, 2048+i//4*128, 512, 128, t, False)
sheet.save(sys.argv[1]+'/signs.webp', quality=88)
