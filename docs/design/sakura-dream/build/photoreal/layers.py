import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, gaussian_filter1d
src=Image.open('dl/fuji-src.jpg').convert('RGB'); W,H=src.size
a=np.asarray(src,np.float32)/255
ridge=np.load('ridge.npy')
# --- grade (pink/purple dusk, gold highlights), applied to everything
def grade(x):
    l=x.mean(-1,keepdims=True)
    x=l+(x-l)*1.45
    sh=np.array([0.96,0.80,1.10]); hi=np.array([1.08,0.95,0.90])
    t=np.clip(l*1.6,0,1)
    x=x*(sh*(1-t)+hi*t)
    return np.clip(x,0,1)
a=grade(a)
# exposure: sky lifted most, mountain a little, lake and town kept deep
yy0=np.arange(H)[:,None].astype(np.float32)
gain=np.where(yy0<1700,1.42,np.where(yy0<1900,1.42-(yy0-1700)/200*0.22,1.20))
a=1-(1-np.clip(a,0,1))**gain[...,None]   # screen-like lift keeps highlights soft
# golden sunset glow along the horizon behind the mountain, right of the summit
gx=np.arange(W)[None,:].astype(np.float32)
glow=np.exp(-((yy0-1650)/420)**2)*np.exp(-((gx-2600)/1900)**2)
a=1-(1-a)*(1-glow[...,None]*np.array([0.30,0.17,0.06]))
a=np.clip(a,0,1)
# --- alpha below the ridge, softer where the edge is cloud
yy=np.arange(H)[:,None]; xx=np.arange(W)[None,:]
soft=np.where((xx<720)|(xx>2900),5.0,1.6)
alpha=np.clip((yy-ridge[None,:])/soft+0.5,0,1).astype(np.float32)
# --- sky plate: under the mountain, continue the sky just above the ridge (blurred along x)
band=np.zeros((W,3),np.float32)
for x in range(W):
    r=int(ridge[x]); band[x]=a[max(0,r-60):max(1,r-12),x].mean(0)
band=np.stack([gaussian_filter1d(band[:,c],80) for c in range(3)],-1)
below=(yy>=ridge[None,:]-12)
sky=np.where(below[...,None],band[None,:,:]*np.ones((H,1,1),np.float32),a)
# feather the seam vertically
seam=np.clip((yy-(ridge[None,:]-40))/28,0,1)[...,None]
sky=a*(1-seam)+band[None,:,:]*seam
rng=np.random.default_rng(3); sky=np.clip(sky+rng.normal(0,0.006,sky.shape),0,1)
# --- frame: summit (1600,1250) -> (48.2%, 28%) of 1080x1350, scale 0.52
def frame(img,w,h,s=0.72,sx=1600,sy=1250):
    cw,ch=w/s*(1080/w),h/s*(1080/w)
    x0=sx-0.482*1080/s; y0=sy-0.26*1350/s
    box=(int(x0),int(y0),int(x0+1080/s),int(y0+1350/s))
    return img.crop(box).resize((w,h),Image.LANCZOS)
skyI=Image.fromarray((sky*255).astype(np.uint8))
mtn=np.dstack([a,alpha]); mtnI=Image.fromarray((mtn*255).astype(np.uint8),'RGBA')
D='/Users/Shared/qr-gift-platform-cleanup/public/customer/sakura/'
for w in (1080,720):
    h=w*1350//1080
    s_=frame(skyI,w,h); m_=frame(mtnI,w,h)
    s_.save(D+f'dusk-{w}.avif','AVIF',quality=58); s_.save(D+f'dusk-{w}.webp','WEBP',quality=80,method=6)
    m_.save(D+f'fuji-{w}.avif','AVIF',quality=60); m_.save(D+f'fuji-{w}.webp','WEBP',quality=82,method=6)
    if w==1080:
        comp=s_.convert('RGBA'); comp.alpha_composite(m_); comp=comp.convert('RGB'); comp.save('comp.jpg',quality=88)
        comp.resize((200,250),Image.LANCZOS).save(D+'dusk-seal-200.avif','AVIF',quality=60); comp.resize((200,250),Image.LANCZOS).save(D+'dusk-seal-200.webp','WEBP',quality=80)
        s_.save('sky-only.jpg',quality=85)
print('ok')
