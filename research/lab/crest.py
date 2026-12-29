"""Track a breaking crest at 30 Hz. Run with the same arguments as lineup.py.

Compare height at each moving point with the chord joining its neighbours
1/6 s earlier and later. A real impact can have a large deviation. Report it
for comparison across revisions, and test that one lip keeps its launch size.
"""
from pathlib import Path
import sys

from replay import archived_page, replay


PROBE = """
window.testJump=async()=>{
 S.day=D.days.findIndex(v=>v.d==='2026-12-29');S.hour=D.hours.indexOf(13);
 const nx=125, nt=241;
 const target=new T.WebGLRenderTarget(nx,nt,{type:T.FloatType,depthBuffer:false});
 const pixels=new Float32Array(nx*nt*4);
 const g=new T.BufferGeometry(), pts=[];
 for(let i=0;i<nt;i++)for(let j=0;j<nx;j++)pts.push(j,i,0);
 g.setAttribute('position',new T.Float32BufferAttribute(pts,3));
 const points=new T.Points(g,new T.ShaderMaterial({uniforms,vertexShader:waves+`
 varying vec4 result;
 void main(){
   float x=floor(position.x/5.)*2.-24.;
   float t=position.y/30.-1., m=0.;
   float lead=mod(position.x,5.)-1.;
   float d=29.+(m-omega*(t-2.)-k*incidence.x*x)/(k*incidence.y);
   for(int q=0;q<4;q++) d-=(phaseAt(x,d,t)-m)/(k*incidence.y);
   d-=lead;
   vec4 c;float h;
   vec3 p=unfolded(vec3(x,0.,-d),t,vec2(.15,.13),c,h);
   vec3 C;vec4 sheet=jetAnchor(x,m,t,C);float impact;
   p=receiverAt(p,C,sheet,c,impact);
   result=vec4(p.y,p.z,sheet.x,sheet.w);
   gl_PointSize=1.;
   gl_Position=vec4((position.xy+.5)/vec2(125.,241.)*2.-1.,0.,1.);
 }`,fragmentShader:'varying vec4 result;void main(){gl_FragColor=result;}'}));
 points.frustumCulled=false;
 const sc=new T.Scene();sc.add(points);
 let out={};
 for(let id of ['amado','arrifana','tonel','beliche','cordoama']){
   selectBeach(id);
   await new Promise(requestAnimationFrame);
   renderer.setRenderTarget(target);renderer.render(sc,camera);
   renderer.readRenderTargetPixels(target,0,0,nx,nt,pixels);
   renderer.setRenderTarget(null);
   const delta=[];
   let span=0, active=0;
   for(let x=0;x<nx;x++){
     let launch;
     for(let i=0;i<nt;i++){
       const a=4*(i*nx+x), step=4*nx*5;
       if(i>=5 && i<nt-5) delta.push(Math.abs(pixels[a]-.5*(pixels[a-step]+pixels[a+step])));
       if(pixels[a+3]>.05) {
         launch??=pixels[a+2];
         span=Math.max(span,Math.abs(launch-pixels[a+2]));
         active++;
       }
     }
   }
   delta.sort((a,b)=>a-b);
   out[id]={p99:delta[Math.floor(delta.length*.99)],worst:delta.at(-1),span,active};
   if(renderer.getContext().getError())throw Error(id);
 }
 return out;
};
"""


def check(page):
    page.wait_for_function("typeof testJump==='function'")
    result = page.evaluate("testJump()")
    for name, trace in result.items():
        print(name, "chord error p99/max (cm)", round(100*trace["p99"], 1), round(100*trace["worst"], 1))
        assert trace["span"] < .001, (name, trace)
    assert any(trace["active"] for trace in result.values())


if __name__ == "__main__":
    hook = "  return (h, spot) => {"
    replay(Path(sys.argv[1]), archived_page().replace(hook, PROBE+hook), check)
