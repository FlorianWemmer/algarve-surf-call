import json,subprocess,shutil,re
S='WORK'; N=S+'/next'
old={s['id']:s for s in json.load(open(S+'/hidden/spots_before.json'))}; tun={s['id']:s for s in json.load(open(S+'/hidden/spots_tuned_cams.json'))}
def go(name,L):
    json.dump(L,open(N+'/engine/spots.json','w'),indent=1,ensure_ascii=False)
    o=subprocess.run(['python3',S+'/hidden/judge.py',N],capture_output=True,text=True).stdout
    print(f"{name:<44}",re.search(r'gap.*',o).group(0)); print(' '*44,'yours',re.search(r'sightings: gap (\S+)',o).group(1))
go('A old factors, old close-outs',list(old.values()))
go('B old factors, cam close-outs',[{**s,**({'closes':tun[i]['closes']} if 'closes' in tun[i] else {})} for i,s in old.items()])
go('C cam+report factors, old close-outs',[{**s,'factor':tun[i]['factor']} for i,s in old.items()])
go('D cam+report factors, cam close-outs',list(tun.values()))
cams={'arrifana','amado','praia-da-rocha','mareta','luz-beach','meia-praia'}
go('E only the cam beaches retuned',[{**s,'factor':tun[i]['factor'] if i in cams else s['factor']} for i,s in old.items()])
go('F only the other beaches retuned',[{**s,'factor':tun[i]['factor'] if i not in cams else s['factor']} for i,s in old.items()])
shutil.copy(S+'/hidden/spots_tuned_cams.json',N+'/engine/spots.json')
