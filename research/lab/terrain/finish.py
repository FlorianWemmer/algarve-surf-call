"""work/terrain_raw.json -> data/geo/terrain.json and data/geo/terrain_heights.json.gz"""
import sys; sys.path.insert(0,'work')
from common import *
import gzip, tifffile
from scipy import ndimage as nd
from shapely.geometry import LineString, Point
D=json.load(open(R/'work/terrain_raw.json')); AL=json.load(open(R/'work/fine/out/along.json'))
SCATTER_BAD={'martinhal','salema','burgau','luz-beach','porto-de-mos','meia-praia','vau'}            # the six grids disagree by 10% and more
EVID={'beliche':'A surfer reported strong backwash at high tide on 27 and 28 Dec 2026 (sea 0.8 and 0.7 m above mean at 16:53 and 17:44); guides say the same.','mareta':'Guides: high tide brings shorebreak and backwash.','ingrina':'Guide: backwash off a large rock.'}
HAZ={
 'arrifana-point':['No beach at high tide: the sea stands against a 65 m cliff.'],
 'amado':['Islet 400 m out on the left with a shallow ridge towards the beach; always above water.'],
 'castelejo':['Rock in the middle of the beach, nearly covered at high tide. Rockfall: keep away from the cliffs.'],
 'ponta-ruiva':['Rocks awash up to 550 m out along the left side.'],
 'telheiro':['Large ledge awash on the right, about 300 m from the middle of the beach.'],
 'beliche':['Little or no dry sand at spring high tide. Rockfall: keep away from the cliffs.'],
 'tonel':['Little dry sand at spring high tide. Rockfall: keep away from the cliffs.'],
 'mareta':['Rockfall: keep away from the cliffs.'],
 'zavial-beach':['No dry sand at spring high tide. Rockfall: keep away from the cliffs.'],
 'zavial-point':['No dry sand at spring high tide.'],
 'cabanas-velhas':['No dry sand at spring high tide: the sea reaches the cliff foot along the whole beach.'],
 'salema':['No dry sand at spring high tide at both ends, below the cliffs.'],
 'ingrina':['Rock 140 m out on the right shows only below mid tide.'],
 'luz-beach':['Rock ribs under water on the left, towards Rocha Negra.'],
 'porto-de-mos':['Rockfall: keep away from the cliffs.'],
 'vau':['Little dry sand at spring high tide below the cliffs.'],
}
def side(s,x,y):
    a=math.radians(s['facing']); return x*math.cos(a)-y*math.sin(a),x*math.sin(a)+y*math.cos(a)
out={}
for s in SPOTS:
    q=D[s['id']]; b=q['backwash']; c=q['cliff']; v=[round(min(1,x/.6),2) for x in b['raw']]; gap=b['break_to_wall_m']; g=lambda x:f'1:{round(1/x)}' if x and x>.005 else 'flat'
    why=[]
    if c['share_of_beach']>=.3: why.append(f"cliff or wall behind {round(100*c['share_of_beach'])}% of the beach, foot {c['behind_mean_waterline_m'][1]} m behind the mean waterline and {c['foot_above_sea_level_m']} m above the tide zero")
    else: why.append('no cliff close behind the sand' if c['share_of_beach']<.15 else f"cliff behind {round(100*c['share_of_beach'])}% of the beach only")
    why.append(f"sand {g(q['beach']['slope_high_tide'])} at high tide")
    if gap: why.append(f"waves break about {gap} m from the wall at high tide")
    reach=bool(v[3]>=.5 and gap and gap<=80)
    conf='low' if s['id'] in('praia-da-rocha','martinhal') or q['beach']['length_m']<200 else 'good' if s['id']=='beliche' else 'fair'
    for r in q['rocks']:
        a,o=side(s,*r['xy']); t=r['top_m']; r['kind']='unknown height' if t is None else 'stack' if t>1.6 else 'awash' if t>-1.9 else 'under water'; r['side']='left' if a<-60 else 'right' if a>60 else 'middle'
        w=r.pop('whole_cell_m',None)
        if r['kind'] in('stack','awash') and w is not None and w<=-1.9 and not r['white_2026']: r['doubtful']=True      # one high echo in a deep cell: white water on 2 of 19 such places, on 45 of 91 where the whole cell is high
    wall=[LineString(m['line']) for m in q['breakwaters'] if len(m['line'])>1]; q['rocks']=[r for r in q['rocks'] if not any(w.distance(Point(r['xy']))<20 for w in wall)]
    for r in q['reefs']:
        P=np.array(r['outline']).mean(0); a,o=side(s,*P); r['side']='left' if a<-60 else 'right' if a>60 else 'middle'; r['maybe_sandbar']=r['maybe_sandbar'] or s['id'] in('meia-praia','praia-da-rocha') or (r['area_m2']<6500 and r['depth_at_lowest_tide_m'][1]<1.5)
    c.pop('dry_sand_at_spring_high_m',None) if c['share_of_beach']<.15 else None
    out[s['id']]={'origin':q['origin'],'beach':q['beach'],'headlands':{k:h for k,h in q['headlands'].items()},'cliff':c,'walls':q['walls'],'breakwaters':q['breakwaters'],'rocks':q['rocks'],'reefs':q['reefs'],'streams':q['streams'],'steps':q['steps'],
      'size_along_beach':None if s['id'] in SCATTER_BAD else AL[s['id']],
      'backwash':{'value':v,'reaches_lineup':reach,'why':'; '.join(why)+'.','confidence':conf,**({'evidence':EVID[s['id']]} if s['id'] in EVID else {})},
      'skyline':{'sand_at':q['sun']['sand_at'],'sand':q['sun']['sand'],'water':q['sun']['water']},'sun_28_dec':q['sun']['2026-12-28'],
      **({'hazard_add':HAZ[s['id']]} if s['id'] in HAZ else {})}
DOC={'made':'2026-12-29','frame':'metres east and north of origin (the spot point in engine/spots.json); heights in metres above the zero of engine/tide.py, which lies 0.38 m above today\'s mean sea level; left and right as seen looking out to sea',
 'sources':{'LiDAR':'EMODnet high resolution bathymetry 590_HR_Lidar_Sul and _Algarve (survey 2011 by DGT and APA, IHPT), CC BY 4.0, cells about 14 m, chart zero taken as 2.4 m below the zero of engine/tide.py (until 29 Dec 2026: 2.1; corrected with calm waterlines on 8 satellite scenes and the Lagos tide table, +-0.15 m)','OSM':'OpenStreetMap contributors, ODbL 1.0, 28 Dec 2026','GLO-30':'Copernicus DEM, skyline and land beyond the LiDAR','Sentinel-2':'Copernicus Sentinel data 2026, low-tide scenes 31 Aug, 14 and 26 Dec'},
 'fields':{'beach':'length measured, slope as rise over run in 2011','headlands':'end_of_bay: outermost point within 1.3 km to that side, sticks_out_m beyond the waterline; cuts_swell_from: first bearing without open sea','cliff':'height 25/50/90% along the beach; behind_mean_waterline_m 25/50/75%; dry_sand_at_spring_high_m between water and cliff without waves',
  'rocks':'top_m good to about 1 m, narrow tips can be several metres higher (14 m cells); foot_m sea floor beside it; kind stack = never covered by the tide, awash = covered and uncovered, under water; white_2026 = white water on it in low-tide satellite pictures; doubtful = only the highest laser echo of a deep cell reaches this height, may not be there','reefs':'rough sea floor in the LiDAR; depth at lowest tide 10/50/90%; maybe_sandbar: on the open coast bars look alike',
  'size_along_beach':'set size at 200 m left, 100 m left, middle, 100 m right, 200 m right of the spot point, 1 = beach average; 14 s swell from 270 to 310 degrees; null where our grids disagree',
  'backwash':'0 to 1 at sea level -1.3, 0, 0.6, 1.1, 1.6 m; for a 1.5 m, 13 s set; 1 = 60% of the wave comes back; reaches_lineup: waves break within 80 m of the wall. Our estimate: rock is taken to return 70%, winter sand 0 to 0.7 m lower than in 2011. Not used in the score: it did not improve the choice of beach','skyline':'height of the horizon in degrees every 5 degrees of compass, from the sand and from the line-up'},
 'confidence':{'headlands':'high','cliff':'high','beach':'fair: sand moves, survey of summer 2011','rocks':'high above water, fair below','reefs':'fair, low on the open west coast','streams, steps, walls':'as mapped in OpenStreetMap','backwash':'per beach','size_along_beach':'fair: same order as the guides at Arrifana, Tonel and Zavial, no measurements'}}
(R/'data/geo/terrain.json').write_text(json.dumps({'about':DOC,'beaches':out},separators=(',',':'),ensure_ascii=False),encoding='utf-8')
# heights
p=tifffile.TiffFile(R/'data/archive/seafloor_emodnet_2024.tif').pages[0]; a=p.tags['ModelTransformationTag'].value; E=p.asarray().astype(float)
N,CELL=81,20.; ax=(np.arange(N)-N//2)*CELL; H={}
for s in SPOTS:
    X,Y=np.meshgrid(ax,ax); la,lo=m2ll(X,Y,s['lat'],s['lon']); f=np.arange(-6,7,6.)
    z=np.nanmean([lid(*m2ll(X+i,Y+j,s['lat'],s['lon'])) for i in f for j in f],axis=0)-MSL
    g=glo(la,lo)+.8; e=bil(E,(la-a[7])/a[5]-.5,(lo-a[3])/a[0]-.5)-MSL
    alt=np.where(g>1.5,g,np.minimum(e,-.3)); ok=np.isfinite(z)
    i=nd.distance_transform_edt(~ok,return_distances=False,return_indices=True); near=np.where(ok,z,0)[tuple(i)]; d=nd.distance_transform_edt(~ok)*CELL
    same=np.sign(near)==np.sign(alt); w=np.where(same,np.clip(1-d/80,0,1),0); h=np.where(ok,z,w*near+(1-w)*alt)
    H[s['id']]=[int(round(v*10)) for v in h.ravel()]
json.dump({'about':'height above the zero of engine/tide.py in decimetres (chart zero = -24), 81 x 81 points 20 m apart centred on the origin in terrain.json, rows from south to north, west to east. EMODnet LiDAR 2011 (CC BY 4.0), gaps from Copernicus GLO-30 and EMODnet DTM 2024','n':N,'cell_m':CELL,'beaches':H},gzip.open(R/'data/geo/terrain_heights.json.gz','wt',encoding='utf-8'),separators=(',',':'))
print((R/'data/geo/terrain.json').stat().st_size,(R/'data/geo/terrain_heights.json.gz').stat().st_size)
for i,q in out.items(): print(f"{i:18} bw {q['backwash']['value']} reach {q['backwash']['reaches_lineup']} dry {q['cliff'].get('dry_sand_at_spring_high_m')} rocks { {k:sum(r['kind']==k for r in q['rocks']) for k in ('stack','awash','under water','unknown height')} } reefs {[(r['side'],r['area_m2'],r['depth_at_lowest_tide_m'][1],r['maybe_sandbar']) for r in q['reefs']]}")
