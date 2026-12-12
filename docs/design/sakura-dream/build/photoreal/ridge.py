import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, gaussian_filter1d, median_filter
im=Image.open('dl/fuji-src.jpg').convert('RGB'); W,H=im.size
a=np.asarray(im,np.float32)/255
L=a@np.array([0.299,0.587,0.114],np.float32)
# saturation-ish: pink sky has r>b; snow ~neutral/blue
chroma=a[...,0]-a[...,2]
# guide polyline in quarter-res preview coords (x, y in crop) -> full res (y + 240)*4
P=[(0,1532),(400,1562),(600,1590),(700,1605),(900,1535),(1100,1452),(1300,1369),(1450,1302),(1540,1260),(1600,1250),(1660,1250),(1750,1300),(1840,1356),(2000,1450),(2200,1536),(2400,1600),(2600,1650),(2920,1710),(3200,1715),(3600,1740),(4000,1760),(4380,1810),(4800,1830)]
px=np.array([p[0] for p in P]); py=np.array([p[1] for p in P])
guide=np.interp(np.arange(W),px,py)
G=gaussian_filter(L,1.5); C=gaussian_filter(chroma,1.5)
gy=np.zeros_like(G); gy[1:-1]=G[2:]-G[:-2]
gc=np.zeros_like(C); gc[1:-1]=C[:-2]-C[2:]  # chroma drops entering snow/cloud
score=np.abs(gy)+0.8*np.abs(gc)
ridge=np.zeros(W)
R=11
for x in range(W):
    g=int(guide[x]); lo,hi=max(1,g-R),min(H-2,g+R)
    col=score[lo:hi,x]*np.exp(-((np.arange(lo,hi)-g)/(R*0.9))**2)
    ridge[x]=lo+np.argmax(col)
ridge=median_filter(ridge,size=15)
ridge=gaussian_filter1d(ridge,2.0)
np.save('ridge.npy',ridge)
pv=(a*255).astype(np.uint8)
for x in range(W):
    y=int(ridge[x]); pv[y-2:y+1,x]=[0,255,0]
Image.fromarray(pv).crop((400,900,3200,1900)).resize((1400,500)).save('ridge-prev.jpg',quality=85)
Image.fromarray(pv).crop((1400,1150,2100,1450)).save('ridge-zoom.jpg',quality=88)
