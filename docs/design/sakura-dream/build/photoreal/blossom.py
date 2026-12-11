import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, binary_erosion
D='/Users/Shared/qr-gift-platform-cleanup/public/customer/sakura/'
def save(rgba,name,size):
    im=Image.fromarray((np.clip(rgba,0,1)*255).astype(np.uint8)).resize(size,Image.LANCZOS)
    im.save(D+name+'.avif','AVIF',quality=62); im.save(D+name+'.webp','WEBP',quality=84,method=6)
    bg=Image.new('RGBA',im.size,(40,36,60,255)); bg.alpha_composite(im); bg.convert('RGB').save(name+'-prev.jpg',quality=85)
# --- bough: blue-sky key
a=np.asarray(Image.open('dl/B_4Bij5NXwIeI.jpg').convert('RGB'),np.float32)/255
a=a[40:1559]  # 2400x1519
d=a[...,2]-a[...,0]
skym=(d>0.38).astype(np.float32)
num=np.stack([gaussian_filter(a[...,c]*skym,25) for c in range(3)],-1); den=gaussian_filter(skym,25)[...,None]
sky=num/np.maximum(den,1e-4)
dsky=sky[...,2]-sky[...,0]
alpha=np.clip((dsky-d)/np.maximum(dsky-0.02,0.2),0,1)
alpha=np.clip((alpha-0.08)/0.84,0,1)
fg=(a-(1-alpha[...,None])*sky)/np.maximum(alpha[...,None],0.05)
fg=np.clip(fg,0,1)
edge=(alpha<0.97)[...,None]
fg=np.where(edge,np.concatenate([fg[...,:2],np.minimum(fg[...,2:3],np.maximum(fg[...,0:1],fg[...,1:2])*1.02)],-1),fg)
# warm the cutout slightly toward dusk light, keep pinks
fg=fg*np.array([1.02,0.97,0.97])
rgba=np.dstack([fg,alpha])[:, ::-1]   # mirror: the bough enters from the right
save(rgba,'bough-900',(1350,855))
# --- sprig: black-background key (unpremultiply)
b=np.asarray(Image.open('dl/B_lFTtQqVfx6g.jpg').convert('RGB'),np.float32)/255
b=b[370:1611,700:2400]
bl=np.percentile(b.reshape(-1,3),5,axis=0)
x=np.clip((b-bl)/(1-bl),0,1)
al=np.clip((x.max(-1)-0.035)/0.30,0,1)
fg=np.clip(x/np.maximum(al[...,None],0.05),0,1)
save(np.dstack([fg,al]),'sprig-520',(780,570))
print('ok')
