import sys
from PIL import Image, ImageDraw, ImageFont
# sheet.py out.png shots_dir names... : each a row of front/quarter/side; COLS animals per row
import os
out, d, names = sys.argv[1], sys.argv[2], sys.argv[3:]
views=os.environ.get('V','front,quarter,side').split(',')
s=int(os.environ.get('S','420')); cols=int(os.environ.get('COLS','1'))
rows=(len(names)+cols-1)//cols
W=cols*s*len(views); H=rows*(s+24)
im=Image.new('RGB',(W,H),'#ffffff'); dr=ImageDraw.Draw(im)
f=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',15)
labels={}
try:
    for l in open(f'{d}/labels.txt'):
        k,v=l.rstrip('\n').split('\t'); labels[k]=v
except Exception: pass
for i,n in enumerate(names):
    x0=(i%cols)*s*len(views); y0=(i//cols)*(s+24)
    for k,v in enumerate(views):
        try:
            p=Image.open(f'{d}/{n}-{v}.png').convert('RGB')
        except Exception: continue
        w,h=p.size; m=min(w,h); p=p.crop(((w-m)//2,(h-m)//2,(w+m)//2,(h+m)//2)).resize((s,s),Image.LANCZOS)
        im.paste(p,(x0+k*s,y0))
    dr.text((x0+8,y0+s+3),labels.get(n,n),fill='#333',font=f)
im.save(out,quality=88)
