"""Candidate-design arithmetic only. Does not load game code or simulate real play."""
import csv, json, math, random
from pathlib import Path
ROOT = Path(__file__).resolve().parents[4]
OUT = Path(__file__).resolve().parent
P = {r['key']:float(r['value']) for r in csv.DictReader((ROOT/'data/assimilation-control-proposal.csv').open())}
F = ['folded-slab','fibre-knot','broken-shell','granular-ridge','membrane-rim','gel-flow']
def context(a,c,bridge=None,exemption=0):
    h=a[c]
    if bridge and c in bridge:  # bridge is a previously admitted departure configuration
        other=next(i for i in bridge if i!=c)
        h += P['control_bridge']*min(a[c],a[other])
    h/=100; e=max(0,sum(a)/100-h-exemption/100)
    return {'total':sum(a),'compatible':h*100,'foreign':e*100,
       'saturated_radius':1-P['vision_loss']+P['matched_vision_recovery']*h,
       'perception_radius':1-P['matched_perception_reduction']*h,
       'kindling_bonus':P['matched_kindling_bonus']*h,
       'pollution_multiplier':1+P['foreign_pollution_gain']*e,
       'foreign_speed_multiplier':1-P['foreign_speed_loss']*e,
       'saturated_speed':(1-P['pollution_speed_loss'])*(1-P['foreign_speed_loss']*e),
       'attack_multiplier':1-P['foreign_attack_loss']*e}
def add(a,c,d,active=False,anchor=None):
    out=list(a); filled=min(d,100-sum(out));out[c]+=filled
    remainder=(d-filled)*(1 if active else P['saturated_replacement_efficiency'])
    available=[max(0,x-(min(x,P['control_anchor']) if i==anchor else 0)) if i!=c else 0 for i,x in enumerate(out)]
    total=sum(available); transfer=min(total,remainder)
    if total:
        out=[x-transfer*available[i]/total for i,x in enumerate(out)]
        out[c]+=transfer
    return out
rows=[]
for label,a,c,pair,exc in [
 ('clean',[0]*6,0,None,0),('early_foreign15',[0,15,0,0,0,0],0,None,0),
 ('specialist60_home',[0,60,0,0,0,0],1,None,0),('specialist60_away',[0,60,0,0,0,0],0,None,0),
 ('pure100_home',[0,100,0,0,0,0],1,None,0),('pure100_away',[0,100,0,0,0,0],0,None,0),
 ('dual50_plain',[0,50,0,0,50,0],1,None,0),('dual50_bridged',[0,50,0,0,50,0],1,(1,4),0),
 ('dual50_away',[0,50,0,0,50,0],0,(1,4),0),('spread_six',[100/6]*6,1,None,0),
 ('foreign60_lining',[0,60,0,0,0,0],0,None,8),('foreign60_rare_lining',[0,60,0,0,0,0],0,None,20),
 ('light20_home',[0,20,0,0,0,0],1,None,0),('light20_away',[0,20,0,0,0,0],4,None,0),
 ('specialist80_home',[0,80,0,0,0,0],1,None,0),('specialist80_away',[0,80,0,0,0,0],4,None,0),
 ('mixed60_20_fibre',[0,60,0,0,20,0],1,None,0),('mixed60_20_membrane',[0,60,0,0,20,0],4,None,0),
 ('mixed60_20_granular',[0,60,0,0,20,0],3,None,0)]:
    rows.append({'scenario':label,**{k:round(v,6) for k,v in context(a,c,pair,exc).items()}})
with (OUT/'scenarios.csv').open('w') as f:
    w=csv.DictWriter(f,fieldnames=rows[0].keys(),lineterminator='\n');w.writeheader();w.writerows(rows)
progress=[]
for grade in ['low','medium','severe']:
 for resistance in [1,.32]:
  for sites in [0,1,3]:
   # Explicit assumption: FOUR minutes already at P=100, not total sortie time.
   passive=4*P['rate_'+grade]*resistance; active=sites*P['active_uptake_points']
   gain=passive+active
   replace=passive*P['saturated_replacement_efficiency']+active
   progress.append(dict(grade=grade,resistance_factor=resistance,full_minutes=4,active_sites=sites,
      gain_below_cap=round(gain,4),sorties_to_30=math.ceil(30/gain),
      replacement_at_cap=round(replace,4),sorties_to_replace60=math.ceil(60/replace)))
with (OUT/'progression.csv').open('w') as f:
 w=csv.DictWriter(f,fieldnames=progress[0].keys(),lineterminator='\n');w.writeheader();w.writerows(progress)
rng=random.Random(20261023)
for i in range(500):
 a=[rng.random() for _ in range(6)]; total=rng.uniform(0,100);a=[v/sum(a)*total for v in a]
 c=i%6; d=rng.uniform(0,10); anchor=(i+2)%6
 out=add(a,c,d,i%2==0,anchor)
 assert abs(sum(out)-min(100,sum(a)+d))<1e-8
 assert min(out)>=-1e-8 and sum(out)<=100+1e-8 and out[anchor]>=min(a[anchor],20)-1e-8
 ctx=context(a,c,((c+1)%6,c),8)
 assert 0<=ctx['compatible']<=sum(a)+1e-8 and 0<=ctx['foreign']<=100
 assert .55<=ctx['saturated_radius']<=.9+1e-8 and .81<=ctx['saturated_speed']<=.9+1e-8
# Foreign mass cannot manufacture adaptation where the paired local mass is absent.
assert context([100,0,0,0,0,0],1,(0,1))['compatible']==0
assert context([50,50,0,0,0,0],0,(0,1))['compatible']==75
assert abs(context([50,14.99,0,0,0,0],0,(0,1))['compatible']-57.495)<1e-8
assert add([100,0,0,0,0,0],0,2,True)==[100,0,0,0,0,0]
# Equal local mass gives equal adaptation, but additional foreign mass retains its cost.
light=context([0,0,0,0,20,0],4)
mixed=context([0,60,0,0,20,0],4)
assert light['compatible']==mixed['compatible']==20
assert light['saturated_radius']==mixed['saturated_radius']
assert light['foreign']==0 and abs(mixed['foreign']-60)<1e-8
assert abs(mixed['pollution_multiplier']-1.3)<1e-8
# Fractional yield and checkpoint arithmetic: 5 small pieces at max affinity -> +1.
carry=0; extra=0
for _ in range(5):
 raw=carry+P['matched_kindling_bonus'];n=math.floor(raw+1e-9);extra+=n;carry=raw-n
assert extra==1 and abs(carry)<1e-8
worlds=list(csv.DictReader((ROOT/'data/rift-native-worlds.csv').open()))
assert len(worlds)==108 and {w['family'] for w in worlds}==set(F)
summary={'design_only':True,'random_arithmetic_cases':500,'contexts':len(rows),'progression_assumptions':len(progress),
 'world_family_mapping':108,'mass_and_caps':True,'bridge_no_free_family':True,'fractional_yield':True,
 'matching_and_foreign_coexist':True,
 'limitations':['Not runtime tests or gameplay simulation','Four saturated minutes and node counts are assumptions, not observed trip duration','No healing economy / mortality / loot probability simulation','No proof of fun, visual quality, GPU cost or balance']}
(OUT/'checks.json').write_text(json.dumps(summary,ensure_ascii=False,indent=2)+'\n')
print(json.dumps(summary,ensure_ascii=False))
