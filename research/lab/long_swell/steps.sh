cd "$(dirname "$0")/.."
row(){ STEP=$1 python3 -c "import sys; sys.path[:0]=['lab','engine']; import bench; bench.sheet('$2','2025-06-30')" | python3 -c "
import json,sys; d=json.load(sys.stdin); print('%-28s n%-4d gap %.3f in30 %.3f bias %.3f scat %.3f rank %.3f top5 %.3f miss %.3f | %s | %s | %s'%('$1',d['records'],d['typical_gap'],d['within_30'],d['bias'],d['scatter'],d['rank'],d['top5'],d['missed'],d.get('west','')[5:],d.get('sagres','')[5:],d.get('south','')[5:]))"; }
for since in 2012-01-01 2021-10-01 2024-10-01; do echo "== since $since"; for s in ${@:-none close peak split flux width close,peak close,peak,split close,peak,split,flux close,peak,split,flux,width}; do row $s $since; done; done
