import sys
from PIL import Image, ImageDraw, ImageFont
S=sys.argv[1]; F='/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'
def f(n): return ImageFont.truetype(F,n)
import numpy as np
def middle(name):
    # rows the animal itself takes (not its shadow, not the buttons in the corners)
    a=np.asarray(Image.open(f'{S}/{name}.png').convert('RGB')).astype(int); h,w,_=a.shape; bg=a[h//2,3]; q=a[:,int(.12*w):int(.88*w)]
    far=np.abs(q-bg).max(2)>70; sat=(q.max(2)-q.min(2))>30; m=(far&sat)|(q.max(2)<150); rows=np.where(m.sum(1)>6)[0]; return rows[0],rows[-1]
def tile(name,w,h,at=None):
    im=Image.open(f'{S}/{name}.png').convert('RGB'); lo,hi=at or middle(name); ch=min(im.height,round(im.width*h/w)); y=max(0,min(im.height-ch,(lo+hi)//2-ch//2))
    return im.crop((0,y,im.width,y+ch)).resize((w,h),Image.LANCZOS)
def both(a,b): p,q=middle(a),middle(b); return min(p[0],q[0]),max(p[1],q[1])
BG='#f8f4e9'; INK='#2a2622'
names=[l.split(' ',2) for l in open(sys.argv[2]) if l[0].isdigit()]
W,H=620,640; im=Image.new('RGB',(4*W+50,3*(H+60)+10),'white'); d=ImageDraw.Draw(im)
for i,(k,n,rest) in enumerate(names):
    x,y=10+(i%4)*(W+10),10+(i//4)*(H+60); im.paste(tile(f's-{k}',W,H),(x,y)); d.text((x+8,y+H+10),f"{n}  ·  {rest.split('—')[0].strip().lower()}",fill=INK,font=f(26))
im.save(f'{S}/7-surprises.jpg',quality=90)
rows=[('duck','Duck: feet round (before) and flat (now)'),('penguin','Penguin: feet round (before) and flat (now)'),('dragon','Dragon: wings small (before) and large (now)'),('whale','Whale: without spout (before) and with it (now)')]
W,H=660,680; im=Image.new('RGB',(4*W+70,2*(H+62)+H//1+70),'white'); d=ImageDraw.Draw(im)
for i,(k,t) in enumerate(rows):
    x,y=10+(i%2)*(2*W+30),10+(i//2)*(H+62); im.paste(tile(f'c-{k}-old',W,H,both(f'c-{k}-old',f'c-{k}-new')),(x,y)); im.paste(tile(f'c-{k}-new',W,H,both(f'c-{k}-old',f'c-{k}-new')),(x+W+8,y)); d.text((x+8,y+H+10),t,fill=INK,font=f(30))
y=10+2*(H+62)
for i,(k,t) in enumerate([('brown','Sheep as it comes: brown'),('cream','Cream face'),('black','Black face'),('grey','Grey wool')]):
    x=10+i*(W+12); im.paste(tile(f'c-sheep-{k}',W,H),(x,y)); d.text((x+8,y+H+8),t,fill=INK,font=f(30))
im.save(f'{S}/8-before-and-after.jpg',quality=90)
for n in ('7-surprises','8-before-and-after'):
    a=Image.open(f'{S}/{n}.jpg'); a.thumbnail((1500,1500)); a.save(f'{S}/../page/{n}-small.jpg',quality=88)
