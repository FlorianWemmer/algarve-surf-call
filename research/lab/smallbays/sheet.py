import cv2,numpy as np
S='/private/tmp/claude-501/s/261589857428/scratchpad/'
def sheet(f,times,w,out):
    c=cv2.VideoCapture(S+f); fps=c.get(5); ims=[]
    for t in times:
        c.set(1,int(t*fps)); ok,im=c.read()
        if not ok: continue
        im=cv2.resize(im,(w,int(im.shape[0]*w/im.shape[1])),interpolation=cv2.INTER_AREA); cv2.putText(im,f'{t:.1f}',(4,16),0,.5,(0,0,255),1); ims.append(im)
    n=8; rows=[np.hstack(ims[i:i+n]+[np.zeros_like(ims[0])]*(n-len(ims[i:i+n]))) for i in range(0,len(ims),n)]; cv2.imwrite(out,np.vstack(rows))
sheet('cabanas/c.mp4',[x*3.4 for x in range(24)],230,'cab.jpg'); sheet('zavial/15.01.52.mp4',[x*1.35 for x in range(16)],230,'zav.jpg')
