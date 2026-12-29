"""Compare simulated white water to December satellite masks without publishing.

Run from the checkout with Python Playwright, Chrome and a local copy of the
Three.js module pinned in web/template.html. Pass the path to that module.
The mask dates also informed the sand map. This measures spatial agreement
on those dates, not performance on an unseen day.
"""
import gzip
import json
import math
from pathlib import Path
import statistics
import sys

from replay import ROOT, archived_page, replay
import backtest, build, currents, model, sets, tide as tides


def cells(beach, spot, day, tide):
    """Offshore and lateral metres in the same frame as the wave mesh."""
    mask = beach[f"foam_{day}dec"]
    bit, foam = mask[0], bytearray()
    for count in mask[1:]:
        foam.extend(bytes([bit]) * count)
        bit ^= 1
    angle = math.radians(spot["facing"])
    c, s = math.cos(angle), math.sin(angle)
    lat, lon = beach["lat"], beach["lon"]
    scale = 111320 * math.cos(math.radians(spot["lat"]))
    for j, depth in enumerate(beach["depth_dm"]):
        if not 0 < depth / 10 + tide <= 6:
            continue
        row, col = divmod(j, lon[2])
        east = (lon[0] + col * (lon[1] - lon[0]) / (lon[2] - 1) - spot["lon"]) * scale
        north = (lat[0] + row * (lat[1] - lat[0]) / (lat[2] - 1) - spot["lat"]) * 110960
        x, q = c * east - s * north, s * east + c * north
        if max(abs(x), abs(q)) < 299:
            yield [round(x, 2), round(q, 2), foam[j]]


# Sample foam before lighting. The water contributes green in proportion
# to its opacity, retaining the foam in any visible swash below.
SAMPLE = """
window.openBeach=()=>{
  S.level='expert';
  // Only the full view changes beaches without a flight.
  if(S.mode!=='full') openScene(false);
  window.showBeach('arrifana',D.days.findIndex(d=>d.d==='2026-12-29'),D.hours.indexOf(9));
};
// Choosing a beach also picks its best hour. Put the wanted one back.
window.showBeach=(key,dayIndex,hour)=>{
  selectBeach(key);
  S.day=dayIndex;
  S.hour=hour;
  drawScene();
};
window.sampleFoam=async ({key,cell,angle,rhythm,tide,along,points})=>{
  const d=day(), i=S.hour;
  d.current[key][i]=[along];
  d.incidence[key][i]=angle;
  d.rhythm[key][i]=rhythm;
  d.sea[i]=tide;
  d.h[key][i]=cell;
  showBeach(key,S.day,i);
  if(beach.spot.id!==key || S.hour!==i) throw Error('The scene did not open '+key);
  await new Promise(requestAnimationFrame);
  const gl=renderer.getContext(), width=gl.drawingBufferWidth, height=gl.drawingBufferHeight;
  const half=310*width/height;
  const cam=new T.OrthographicCamera(-half,half,310,-310,1,1600);
  cam.position.set(coast.position.x,700,coast.position.z-29);
  cam.up.set(0,0,-1);
  cam.lookAt(coast.position.x,0,coast.position.z-29);
  const pixels=new Uint8Array(4*width*height), frames=[];
  sky.visible=puffs.visible=spray.visible=false;
  for(let f=0;f<31;f++){
    uniforms.clock.value=(f+.5)*uniforms.interval.value/31;
    renderer.render(scene,cam);
    gl.readPixels(0,0,width,height,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
    let hit=0,miss=0,extra=0,total=0;
    const strips=Array.from({length:11},()=>[[],[]]);
    for(const [x,q,ref] of points){
      const X=Math.round(width/2+x*height/620), Y=Math.round(height/2+q*height/620);
      let sum=0,n=0;
      for(let dy=-4;dy<=4;dy++) for(let dx=-4;dx<=4;dx++){
        const j=4*((Y+dy)*width+X+dx);
        if(pixels[j+1]>0 && pixels[j+2]===0){sum+=pixels[j];n++;}
      }
      if(n<=40)continue;
      total++;
      const visible=Math.round(sum/n)>=13;
      const strip=strips[5+Math.floor(x/50+.5)];
      if(strip){
        if(ref)strip[0].push(q);
        if(visible)strip[1].push(q);
      }
      if(visible){if(ref)hit++;else extra++;}
      else if(ref)miss++;
    }
    if(!total || gl.getError()) throw Error('Missing water samples for '+key);
    frames.push([(miss-extra)/total,hit/Math.max(1,hit+miss+extra),strips]);
  }
  return frames;
};
"""


def instrument():
    """Build in memory. Replace colours only in the test copy of the shader."""
    html = archived_page()
    # Fixed grain, black unfoamed film, white lace on both sides of the waterline.
    changes = [
        ("vec3 wash=mix(base,sheen+.05*detail.b", "vec3 wash=mix(base,vec3(0.)"),
        ("wash+=film*", "wash+=0.*"),
        ("wash=mix(wash,vec3(.88,.94,.92)", "wash=mix(wash,vec3(1.)"),
        ("c=swashFilm(c,p,v.y,", "cover=swashFilm(vec3(cover),p,v.y,"),
        ("smoothstep(.4,1.15,column)),-depth,length(fall));", "smoothstep(.4,1.15,column)),-depth,length(fall)).x;"),
        ("if (cameraPosition.y>0. && sand>.01", "colour=vec3(0.); if (cameraPosition.y>0. && sand>.01"),
        ("gl_FragColor=vec4(air(colour,point,1.),1.);", "gl_FragColor=vec4(colour.r,0.,0.,1.);"),
        ("gl_FragColor=vec4(air(c,world,1.),alpha);", "gl_FragColor=vec4(cover,1.,0.,alpha);"),
        ("  const scenery=(h, spot) => {", SAMPLE + "  const scenery=(h, spot) => {"),
    ]
    for old, new in changes:
        if html.count(old) != 1:
            raise ValueError(f"Update the renderer probe for {old}")
        html = html.replace(old, new)
    return html


def outer_foam(frames):
    """Median cross-shore shift in metres, positive seaward. Compare only paired strips."""
    def edge(points):
        return statistics.quantiles(points, n=10, method="inclusive")[-1]

    offsets = []
    for strip in zip(*frames):
        paired = [edge(sim) - edge(ref) for ref, sim in strip if min(len(sim), len(ref)) >= 4]
        if len(paired) > len(frames) / 2:
            offsets.append(statistics.median(paired))
    return offsets


def compare(page):
    page.evaluate("openBeach()")
    page.wait_for_function("typeof sampleFoam==='function' && document.querySelector('#scene.full:not(.wait)')")
    with gzip.open(ROOT / "data/geo/shallows.json.gz") as file:
        masks = json.load(file)["beaches"]
    print("date spot absolute_area_gap iou outer_shift_m strips")
    # Sentinel-2 tile 29SNB, UTC equals mainland local time in December.
    for day, captured in ((24, "11:30:59"), (26, "11:30:57")):
        date = f"2026-12-{day}"
        run = model.run(backtest.stored()[date])
        tide = tides.series([f"{date}T{captured}"])[0]
        scores = []
        for spot in run["spots"]:
            key = spot["id"]
            row = run["hours"][key][11]
            r = sets.rhythm(row["parts"], row["face"])
            frames = page.evaluate("sampleFoam", dict(
                key=key, cell=build.cell(row), angle=currents.incidence(spot, row, scene=True),
                rhythm=[r["set_every"] or 1, 0, 0, 0, r["small_face"]], tide=tide,
                along=row["current"]["along"], points=list(cells(masks[key], spot, day, tide))))
            gaps, overlaps, strips = zip(*frames)
            gap, iou = statistics.mean(gaps), statistics.mean(overlaps)
            offsets = outer_foam(strips)
            shift = f"{statistics.median(offsets):+.1f}" if offsets else "NA"
            scores.append((abs(gap), iou))
            print(date, key, f"{abs(gap):.5f} {iou:.5f} {shift} {len(offsets)}")
        print(date, "mean", *(f"{statistics.mean(col):.5f}" for col in zip(*scores)))


def main(three):
    html = instrument()
    replay(three, html, compare)


if __name__ == "__main__":
    if len(sys.argv) != 2 or not Path(sys.argv[1]).is_file():
        raise SystemExit("Usage: python research/lab/foam.py path/to/three.module.min.js")
    main(Path(sys.argv[1]))
