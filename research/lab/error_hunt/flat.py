# flat reports, bad-day reports and big days under the tempting changes
from cv import *
R0=[r for r in R if r.get("face_m_est") is not None]; DD=Data(R0,era_t=1.17/1.31); a=DD.said()
x=np.clip(fit(np.c_[N0,F["height exponent"][0]],N0p+[1.],y-l0,W)[3],-1,0); b=DD.said(hexp=.8+x); print("exponent fitted",.8+x)
for r,p,q in zip(R0,a,b):
    if r["face_m_est"]<=.45: print(r["date"],r["spot"],"seen",r["face_m_est"],"model %.2f, low exponent %.2f"%(p,q))
