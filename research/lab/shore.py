"""Follow the same boards out of the water and back in. Run like lineup.py."""
from pathlib import Path
import sys

from replay import archived_page, replay


PROBE = """
window.checkShore=async()=>{
  const results=[];
  for (const id of ['arrifana','beliche']) {
    S.day=D.days.findIndex(day=>day.d==='2026-12-29');
    S.hour=D.hours.indexOf(9);
    S.level='advanced';
    selectBeach(id);
    await new Promise(requestAnimationFrame);
    const trips=lineup.bases.filter(b=>b.trip);
    if (trips.length!==2 || trips[0].trip.out===trips[1].trip.out) throw Error(id+' shore lanes');
    const tracks=trips.map(b=>({x:b.x,stages:[],low:Infinity,high:-Infinity}));
    // Start with a full trip from the lineup, then watch the second surfer
    // return through the same stages. Read the actual instanced board pose.
    const {stance,duck}=board.geometry.attributes;
    const complete=()=>tracks.every(t=>t.stages.join(' ').includes('swim wade sand wade swim'));
    for(let frame=0;frame<4800;frame++){
      uniforms.clock.value=frame/10;
      paddle(lineup);
      if(board.count!==lineup.bases.length+Number(lineup.limit>0)) throw Error(id+' board count');
      const indices=Array.from({length:board.count},(_,j)=>j);
      for(const track of tracks){
        const i=indices.find(j=>Math.abs(stance.getX(j)-track.x)<.001);
        if(i==null) throw Error(id+' missing surfer');
        const z=riderZ(uniforms,track.x,stance.getY(i));
        const y=coast.geometry.userData.height(track.x-coast.position.x,z-coast.position.z)-uniforms.tide.value;
        const carry=duck.getW(i), m=board.instanceMatrix.array;
        const lift=m[16*i+13], tilt=Math.abs(m[16*i+1]);
        if(!Number.isFinite(z+y+carry+lift+tilt) || Math.abs(track.z-z)>.16 ||
           Math.abs(track.carry-carry)>.08) throw Error(id+' step at '+frame);
        track.z=z;
        track.carry=carry;
        track.low=Math.min(track.low,y);
        track.high=Math.max(track.high,y);
        if(carry===1 && (Math.abs(lift-y-1.01)>.08 || tilt<.9)) throw Error(id+' carry at '+frame);
        const stage=carry===0 && y<-.6 ? 'swim' : carry===1 && y>.22 ? 'sand' :
          carry===1 && y<-.15 ? 'wade' : null;
        if(stage && stage!==track.stages.at(-1)) track.stages.push(stage);
      }
      if(complete()) break;
    }
    if(!complete()) throw Error(JSON.stringify(tracks));
    results.push({id,tracks});
  }
  return results;
};
"""


def check(page):
    page.wait_for_function("typeof checkShore==='function'")
    for result in page.evaluate("checkShore()"):
        for track in result["tracks"]:
            print(result["id"], track["x"], track["stages"], round(track["high"], 2), "m above tide")


if __name__ == "__main__":
    hook = "  return (h, spot) => {"
    replay(Path(sys.argv[1]), archived_page().replace(hook, PROBE + hook), check)
