import sys, glob, os, numpy as np
from PIL import Image
for a in sorted(glob.glob(sys.argv[1]+'/*-alone.png')):
    b=a.replace('-alone','-after')
    if not os.path.exists(b): continue
    x,y=[np.asarray(Image.open(f).convert('RGB')).astype(int) for f in (a,b)]
    d=np.abs(x-y).max(2) if x.shape==y.shape else None
    print(os.path.basename(a)[:-10].ljust(10), 'sizes differ' if d is None else f'{(d>40).sum()} pixels differ, most {d.max()}')
