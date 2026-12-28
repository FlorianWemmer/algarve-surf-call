"""Minimal read-only netCDF4/HDF5 reader, stdlib only. Covers what Copernicus INSTAC mooring files use:
superblock v2/3, OHDR v2, compact or dense links/attributes, chunked (B-tree v1)/contiguous layout, deflate+shuffle."""
import struct, zlib, sys
from array import array
U=0xFFFFFFFFFFFFFFFF
class H5:
    def __init__(s,path):
        s.d=open(path,'rb').read(); d=s.d
        assert d[:8]==b'\x89HDF\r\n\x1a\n' and d[8] in (2,3), 'unsupported superblock %d'%d[8]
        s.fh={}; p=d.find(b'FHDB')
        while p>=0:
            s.fh.setdefault(struct.unpack_from('<Q',d,p+5)[0],[]).append(p); p=d.find(b'FHDB',p+4)
        root=struct.unpack_from('<Q',d,12+24)[0]
        s.vars={}
        m=s.msgs(root); s.gattrs=s.attrs(m)
        for t,b in m:
            if t==6: n,a,_=s.link(b,0); s.vars[n]=a
            if t==2:
                fl=b[1]; o=2+(8 if fl&1 else 0); h=struct.unpack_from('<Q',b,o)[0]
                if h!=U:
                    for blk in s.heap(h):
                        o=0
                        while o<len(blk)-12 and blk[o]==1:
                            n,a,o=s.link(blk,o); s.vars[n]=a
    def msgs(s,a):
        d=s.d; assert d[a:a+4]==b'OHDR'
        fl=d[a+5]; o=a+6+(16 if fl&0x20 else 0)+(4 if fl&0x10 else 0); n=1<<(fl&3)
        size=int.from_bytes(d[o:o+n],'little'); o+=n
        todo=[(o,o+size)]; out=[]; hs=4+(2 if fl&4 else 0)
        while todo:
            o,e=todo.pop(0)
            while o+hs<=e:
                t=d[o]; sz=struct.unpack_from('<H',d,o+1)[0]; b=d[o+hs:o+hs+sz]; o+=hs+sz
                if t==0x10:
                    q,l=struct.unpack_from('<QQ',b); todo.append((q+4,q+l-4))
                else: out.append((t,b))
        return out
    def heap(s,h):
        d=s.d; flags=d[h+9]; mbits=struct.unpack_from('<H',d,h+4+1+2+2+1+4+8*12+2+8+8)[0]; w=(mbits+7)//8
        hd=5+8+w+(4 if flags&2 else 0)
        bl=sorted((int.from_bytes(d[p+13:p+13+w],'little'),p) for p in s.fh.get(h,[]))
        return [d[p+hd:p+hd+65536*4] for _,p in bl]
    def link(s,b,o):
        fl=b[o+1]; o+=2; typ=0
        if fl&8: typ=b[o]; o+=1
        if fl&4: o+=8
        if fl&16: o+=1
        n=1<<(fl&3); L=int.from_bytes(b[o:o+n],'little'); o+=n
        nm=b[o:o+L].decode('utf8','replace'); o+=L
        return nm, struct.unpack_from('<Q',b,o)[0], o+8
    @staticmethod
    def dt(b):
        c=b[0]&15; bits=b[1]; sz=struct.unpack_from('<I',b,4)[0]; e='>' if bits&1 else '<'
        if c==0: return e+({1:'b',2:'h',4:'i',8:'q'}[sz] if bits&8 else {1:'B',2:'H',4:'I',8:'Q'}[sz]),sz
        if c==1: return e+{4:'f',8:'d'}[sz],sz
        if c==3: return 's',sz
        return None,sz
    @staticmethod
    def sp(b):
        r=b[1]; o=4 if b[0]==2 else 8
        return list(struct.unpack_from('<%dQ'%r,b,o))
    def attr(s,b,o):
        v,_,n,t,p=struct.unpack_from('<BBHHH',b,o); o+=8+(1 if v==3 else 0)
        nm=b[o:o+n].split(b'\0')[0].decode('utf8','replace'); o+=n
        f,sz=s.dt(b[o:o+t]); o+=t; dims=s.sp(b[o:o+p]); o+=p
        c=1
        for x in dims:c*=x
        raw=b[o:o+c*sz]; o+=c*sz
        val=raw if f is None else raw.rstrip(b'\0').decode('utf8','replace') if f=='s' else list(struct.unpack(f[0]+f[1]*c,raw))
        if isinstance(val,list) and len(val)==1: val=val[0]
        return nm,val,o
    def attrs(s,m):
        out={}
        for t,b in m:
            if t==0x0C:
                n,v,_=s.attr(b,0); out[n]=v
            if t==0x15:
                fl=b[1]; h=struct.unpack_from('<Q',b,2+(2 if fl&1 else 0))[0]
                if h==U: continue
                for blk in s.heap(h):
                    o=0
                    while o<len(blk)-9 and blk[o]==3:
                        try: n,v,o=s.attr(blk,o); out[n]=v
                        except Exception: break
        return out
    def read(s,name,raw=False):
        m=s.msgs(s.vars[name]); A=s.attrs(m); d=s.d; dims=fmt=lay=None; flt=[]
        for t,b in m:
            if t==1: dims=s.sp(b)
            if t==3: fmt,sz=s.dt(b)
            if t==8: lay=b
            if t==0x0B:
                v,n=b[0],b[1]; o=2 if v==2 else 8
                for _ in range(n):
                    i=struct.unpack_from('<H',b,o)[0]; o+=2; nl=0
                    if v==1 or i>=256: nl=struct.unpack_from('<H',b,o)[0]; o+=2
                    _,nc=struct.unpack_from('<HH',b,o); o+=4+nl+4*nc+(4 if v==1 and nc%2 else 0); flt.append(i)
        N=1
        for x in dims:N*=x
        buf=array(fmt[1],bytes(N*sz)); assert buf.itemsize==sz
        fill=A.get('_FillValue')
        if fill is not None and not isinstance(fill,(list,str,bytes)):
            for i in range(N): buf[i]=fill
        assert lay[0]==3,'layout v%d'%lay[0]
        if lay[1]==1:
            a,l=struct.unpack_from('<QQ',lay,2)
            if a!=U: buf=array(fmt[1],d[a:a+N*sz])
        elif lay[1]==0:
            buf=array(fmt[1],lay[4:4+N*sz])
        else:
            nd=lay[2]; bt=struct.unpack_from('<Q',lay,3)[0]; cd=struct.unpack_from('<%dI'%nd,lay,11)[:-1]
            for cs,mask,off,a in (s.tree(bt,nd) if bt!=U else ()):
                c=d[a:a+cs]
                for k,i in reversed(list(enumerate(flt))):
                    if mask>>k&1: continue
                    if i==1: c=zlib.decompress(c)
                    elif i==3: c=c[:-4]
                    elif i==2:
                        n=len(c)//sz; u=bytearray(len(c))
                        for j in range(sz): u[j::sz]=c[j*n:(j+1)*n]
                        c=bytes(u)
                    else: raise ValueError('filter %d'%i)
                c=array(fmt[1],c)
                if len(dims)==1:
                    n=min(cd[0],dims[0]-off[0]); buf[off[0]:off[0]+n]=c[:n]
                elif len(dims)==2:
                    w=min(cd[1],dims[1]-off[1])
                    for r in range(min(cd[0],dims[0]-off[0])):
                        q=(off[0]+r)*dims[1]+off[1]; buf[q:q+w]=c[r*cd[1]:r*cd[1]+w]
                else: raise ValueError('rank')
        if (fmt[0]=='>')!=(sys.byteorder=='big') and sz>1: buf.byteswap()
        if raw: return dims,buf,A
        sf,ao=A.get('scale_factor',1),A.get('add_offset',0)
        sf=1 if not isinstance(sf,(int,float)) else sf; ao=0 if not isinstance(ao,(int,float)) else ao
        dp=10
        return dims,[None if x==fill or x!=x else round(x*sf+ao,dp) for x in buf],A
    def tree(s,a,nd):
        d=s.d; assert d[a:a+4]==b'TREE'; lv=d[a+5]; n=struct.unpack_from('<H',d,a+6)[0]; o=a+24
        for _ in range(n):
            cs,mask=struct.unpack_from('<II',d,o); off=struct.unpack_from('<%dQ'%nd,d,o+8); o+=8+8*nd
            c=struct.unpack_from('<Q',d,o)[0]; o+=8
            if lv: yield from s.tree(c,nd)
            else: yield cs,mask,off,c
