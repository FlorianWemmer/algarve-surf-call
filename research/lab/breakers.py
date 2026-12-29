"""Compare modelled breakers in the regional and local views. Run like lineup.py."""
from pathlib import Path
import sys
from unittest.mock import patch

from replay import archived_page, replay
import character
import model


PROBE = """
window.checkBreakers=async()=>{
  const gl=renderer.getContext();
  const frame=()=>new Promise(requestAnimationFrame);
  const rows=[];
  for(const id of ['arrifana','amado','beliche','carrapateira-left']){
    const marker=overview.locations.find(m=>m.spot.id===id);
    for(let i=0;i<D.days.length;i++){
      S.day=i;
      S.hour=D.hours.indexOf(9);
      const h=at(id);
      if(!covered(h) || !h[5]) continue;
      selectBeach(id);
      await frame();
      overview.preview({...marker,r:510},2,canvas.height);
      for(const field of ['face','closing','pitching']){
        if(overview.motion[field].value!==uniforms[field].value)
          throw Error(id+' regional mismatch '+day().d+' '+field);
      }
      rows.push([id,day().d+'T09:00',uniforms.closing.value,uniforms.pitching.value,uniforms.alongshore.value]);
    }
  }
  // Hold the camera, weather and set clock fixed. Only change the
  // close-out input in this offline page. Check actual rendered pixels.
  S.day=D.days.findIndex(d=>d.d==='2026-12-29');
  showRegion();
  const marker=overview.locations.find(m=>m.spot.id==='arrifana');
  fitted=false;
  travel({x:marker.x,z:marker.z,r:510,yaw:.1,pitch:1.18});
  uniforms.clock.value=2.5;
  await frame();
  const row=at(marker.spot.id);
  async function capture(risk){
    const copy=row.slice();
    copy[9]=risk;
    day().h[marker.spot.id][S.hour]=copy;
    invalidate();
    await frame();
    const pixels=new Uint8Array(4*canvas.width*canvas.height);
    gl.readPixels(0,0,canvas.width,canvas.height,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
    if(gl.getError()) throw Error('WebGL error');
    return pixels;
  }
  const open=await capture(0), closed=await capture(1);
  let brighter=0;
  for(let i=0;i<open.length;i+=4) if(closed[i]>open[i]+5) brighter++;
  if(!brighter) throw Error('Regional foam ignored the close-out input');
  return {rows,brighter};
};
"""


def main():
    run = model.run
    hours = {}

    def capture(*args, **kwargs):
        output = run(*args, **kwargs)
        if not kwargs.get("lazy"):
            hours.update({spot: dict(zip(output["times"], values)) for spot, values in output["hours"].items()})
        return output

    with patch.object(model, "run", capture):
        html = archived_page()
    hook = "  return (h, spot) => {"
    html = html.replace("locations:markers,preview,", "locations:markers,preview,motion,")
    html = html.replace(hook, PROBE + hook)

    def check(page):
        page.wait_for_function("typeof checkBreakers==='function'")
        result = page.evaluate("checkBreakers()")
        dates = set()
        for spot, time, risk, pitch, drift in result["rows"]:
            row = hours[spot][time]
            dates.add(time)
            chance = round(character.throws(row["face"]), 2)
            t = max(0, min(1, (chance - .25) / (.59 - .25)))
            assert abs(pitch - t*t*(3-2*t)) < 1e-6, (spot, time, pitch)
            assert risk == round(row["shape"], 2), (spot, time, risk)
            assert drift == row["current"]["along"], (spot, time, drift)
        assert len(dates) > 7
        print(len(result["rows"]), "spot-hours matched,", result["brighter"], "brighter pixels at high risk")

    replay(Path(sys.argv[1]), html, check)


if __name__ == "__main__":
    main()
