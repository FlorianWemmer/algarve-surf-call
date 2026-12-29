"""Replay set selection and lineup transitions in an offline copy of the live renderer.

Run python research/lab/lineup.py path/to/three.module.min.js with Playwright and Chrome.
"""
from pathlib import Path
import sys

from replay import archived_page, replay


PROBE = """
window.checkLineup=async ()=>{
  const gl=renderer.getContext();
  let left=0, right=0, fallback=0, frames=0, minGap=Infinity;
  for (const {id} of D.spots) {
    for (const hour of [9,13,16]) {
      S.day=D.days.findIndex(day=>day.d==='2026-12-29');
      S.hour=D.hours.indexOf(hour);
      S.level='advanced';
      selectBeach(id);
      await new Promise(requestAnimationFrame);
      const count=lineup.bases.length+Number(lineup.limit>0);
      const {clock,omega,setPlan}=uniforms, period=2*Math.PI/omega.value;
      const positions=t=>{
        clock.value=t;
        paddle(lineup);
        frames++;
        if(board.count!==count) throw Error(id+' headcount at '+t);
        riders.traverse(mesh=>{
          if (mesh.isInstancedMesh && mesh.count>mesh.instanceMatrix.count)
            throw Error(id+' batch overflow');
        });
        const stance=board.geometry.attributes.stance;
        const xy=[];
        for(let i=0;i<board.count;i++){
          const x=stance.getX(i), z=riderZ(uniforms,x,stance.getY(i));
          if(!Number.isFinite(x+z)) throw Error(id+' nonfinite board');
          for(const [a,b] of xy) minGap=Math.min(minGap,Math.hypot(a-x,b-z));
          xy.push([x,z]);
        }
      };
      if(id==='arrifana' || id==='beliche') {
        if(!setPlan.value[20]) throw Error(id+' missing wave groups');
        clock.value=0;
        for(let i=0;i<4;i++){
          const start=setPlan.value[2*i];
          if(i){
            $('nextSet').click();
            if(!moving || Math.abs(clock.value+9-(start*period+2))>.001 || D.hours[S.hour]!==hour)
              throw Error(id+' missed set '+i);
            $('play').click();
            for(let j=0;j<7;j+=.2) positions(start*period-7+j);
          }
          for(let j=0;j<4*period;j+=.2) positions(start*period+j);
          if(lineup.turn?.seat) left++;
          if(lineup.rightTurn?.seat) right++;
          await new Promise(requestAnimationFrame);
          if(gl.getError()) throw Error(id+' WebGL error');
        }
      }
      // Without rhythm data the first returning surfer can belong to set -1.
      setPlan.value.fill(0);
      uniforms.interval.value=4*period;
      positions(0);
      if(lineup.pool?.filter(seat=>seat.x>0).length>=2) fallback++;
    }
  }
  if(!fallback || !left || !right || minGap<2) throw Error('Check rotation and spacing: '+fallback+' fallbacks, '+left+' left, '+right+' right, '+minGap+' m');
  return {left,right,fallback,frames,minGap};
};
"""


def check(page):
    page.wait_for_function("typeof checkLineup==='function'")
    print(page.evaluate("checkLineup()"))


if __name__ == "__main__":
    if len(sys.argv) != 2 or not Path(sys.argv[1]).is_file():
        raise SystemExit("Usage: python research/lab/lineup.py path/to/three.module.min.js")
    html = archived_page()
    hook = "  return (h, spot) => {"
    if html.count(hook) != 1:
        raise ValueError("Update the lineup probe")
    replay(Path(sys.argv[1]), html.replace(hook, PROBE + hook), check)
