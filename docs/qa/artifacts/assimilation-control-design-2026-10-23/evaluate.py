"""Bounded candidate-design arithmetic; no game, browser or save data is loaded."""
import csv
import json
import math
import random
from pathlib import Path

ROOT = Path(__file__).resolve().parents[4]
OUT = Path(__file__).resolve().parent
P = {r['key']: float(r['value']) for r in csv.DictReader((ROOT / 'data/assimilation-control-proposal.csv').open())}
CONTENT = list(csv.DictReader((ROOT / 'data/assimilation-control-content-proposal.csv').open()))
F = ['folded-slab', 'fibre-knot', 'broken-shell', 'granular-ridge', 'membrane-rim', 'gel-flow']
TECH = {(r['track'], int(r['rank'])): r for r in CONTENT if r['kind'] == 'technique'}
GEAR = {r['id']: r for r in CONTENT if r['kind'] == 'equipment'}


def rank_value(track, rank=0):
    return float(TECH[(track, rank)]['value']) if rank else 0.0


def loadout(ranks=None, equipment=None):
    """Rank values are cumulative, not summed; one shared passive slot."""
    ranks = ranks or {}
    if equipment is not None and (not isinstance(equipment, str) or equipment not in GEAR):
        raise ValueError('exactly one recognized passive item, or none')
    item = GEAR.get(equipment)
    def bonus(effect):
        return float(item['value']) if item and item['effect'] == effect else 0.0
    return {
        'anchor': min(P['anchor_cap'], rank_value('anchor', ranks.get('anchor', 0)) + bonus('anchor_one_family')),
        'bridge': min(P['bridge_cap'], rank_value('bridge', ranks.get('bridge', 0)) + bonus('bridge_efficiency')),
        'relief': min(P['foreign_relief_cap'], bonus('foreign_penalty_relief')),
        'redirect': min(P['uptake_redirect_cap'], rank_value('uptake', ranks.get('uptake', 0))),
    }


def context(a, world, pair=None, config=None):
    config = config or loadout()
    compatible = a[world]
    if pair and world in pair:
        other = next(i for i in pair if i != world)
        compatible += config['bridge'] * min(a[world], a[other])
    h = compatible / 100
    e_raw = max(0, sum(a) / 100 - h)
    e = e_raw * (1 - config['relief'])
    return {
        'total': sum(a), 'compatible': compatible, 'foreign': e_raw * 100, 'foreign_effective': e * 100,
        'saturated_radius': 1 - P['vision_loss'] + P['matched_vision_recovery'] * h,
        'perception_radius': 1 - P['matched_perception_reduction'] * h,
        'kindling_bonus': P['matched_kindling_bonus'] * h,
        'pollution_multiplier': 1 + P['foreign_pollution_gain'] * e,
        'foreign_speed_multiplier': 1 - P['foreign_speed_loss'] * e,
        'saturated_speed': (1 - P['pollution_speed_loss']) * (1 - P['foreign_speed_loss'] * e),
        'attack_multiplier': 1 - P['foreign_attack_loss'] * e,
    }


def input_weights(world, target=None, uptake_rank=0, known=None):
    """Known means historical natural exposure, provided by the future persistent layer."""
    ratio = rank_value('uptake', uptake_rank)
    if target is not None and (known is None or target not in known):
        raise ValueError('target requires prior natural exposure')
    w = [0.0] * 6
    w[world] = 1.0
    if target is not None:
        w[world] -= ratio
        w[target] += ratio
    return w


def add(a, weights, amount, active=False, anchor=None, anchor_points=0):
    """One simultaneous vector transaction; incoming families are not exempt donors."""
    assert amount >= 0 and min(weights) >= 0 and abs(sum(weights) - 1) < 1e-9
    out = list(a)
    protected = [min(v, anchor_points) if i == anchor else 0 for i, v in enumerate(a)]
    filled = min(amount, max(0, P['maximum'] - sum(out)))
    out = [v + filled * w for v, w in zip(out, weights)]
    remaining = (amount - filled) * (1 if active else P['saturated_replacement_efficiency'])
    movable = [max(0, v - locked) for v, locked in zip(out, protected)]
    available = sum(movable)
    transfer = min(remaining, available)
    if available:
        out = [v - transfer * m / available + transfer * w for v, m, w in zip(out, movable, weights)]
    return out


def heal(a, healing_rank=0, targeted_rank=0, target=None):
    capacity = P['broad_healing'] + rank_value('healing', healing_rank)
    if target is not None:
        if not targeted_rank:
            raise ValueError('targeted healing is a learned ability')
        out = list(a)
        out[target] -= min(out[target], capacity * rank_value('targeted', targeted_rank))
        return out
    removed = min(sum(a), capacity)
    return [v * (1 - removed / sum(a)) for v in a] if sum(a) else list(a)


# Fifteen cumulative ranks with independent tracks, local prerequisites and visible costs.
tracks = {'healing', 'targeted', 'uptake', 'anchor', 'bridge'}
assert {track for track, _ in TECH} == tracks and len(TECH) == 15
for track in tracks:
    entries = [TECH[(track, rank)] for rank in (1, 2, 3)]
    assert entries[0]['prev_id'] == ''
    assert all(entries[i]['prev_id'] == entries[i - 1]['id'] for i in (1, 2))
    assert all(r['slot'] == 'none' and int(r['uses']) == 0 and not r['effect'].startswith('unlock_') for r in entries)
    assert 0 < float(entries[0]['value']) < float(entries[1]['value']) < float(entries[2]['value'])
    assert 0 < int(entries[0]['cost_kindling']) < int(entries[1]['cost_kindling']) < int(entries[2]['cost_kindling'])
assert all(r['slot'] == 'passive' and int(r['uses']) > 0 and r['prev_id'] == '' and '无学习许可' in r['requirement'] for r in GEAR.values())
assert P['control_slots'] == 1 and 'active_uptake_pollution_target' not in P
assert loadout({'anchor': 3})['anchor'] == 15
assert loadout({}, 'control_staple')['anchor'] == 10
assert loadout({'anchor': 3}, 'control_staple')['anchor'] == 25
assert abs(loadout({'bridge': 3})['bridge'] - .3) < 1e-9
assert abs(loadout({}, 'control_graft')['bridge'] - .2) < 1e-9
assert loadout({'bridge': 3}, 'control_graft')['bridge'] == .5
assert loadout()['redirect'] == 0 and loadout({'uptake': 3})['redirect'] == .45
try:
    loadout({}, ['control_staple', 'control_graft'])
    raise AssertionError('two passive items admitted')
except ValueError:
    pass
assert abs(20 - heal([20, 15, 0, 0, 0, 0], targeted_rank=1, target=0)[0] - 3) < 1e-9
assert abs(20 - heal([20, 15, 0, 0, 0, 0], 3, 3, 0)[0] - 7.2) < 1e-9
assert heal([2, 15, 0, 0, 0, 0], 3, 3, 0) == [0, 15, 0, 0, 0, 0]
assert abs(sum(heal([50, 50, 0, 0, 0, 0], 3)) - 76) < 1e-9

rows = []
for label, a, world, pair, config in [
    ('clean', [0] * 6, 0, None, loadout()),
    ('early_foreign15', [0, 15, 0, 0, 0, 0], 0, None, loadout()),
    ('specialist60_home', [0, 60, 0, 0, 0, 0], 1, None, loadout()),
    ('specialist60_away', [0, 60, 0, 0, 0, 0], 0, None, loadout()),
    ('pure100_home', [0, 100, 0, 0, 0, 0], 1, None, loadout()),
    ('pure100_away', [0, 100, 0, 0, 0, 0], 0, None, loadout()),
    ('dual50_plain', [0, 50, 0, 0, 50, 0], 1, None, loadout()),
    ('dual50_learned_bridge', [0, 50, 0, 0, 50, 0], 1, (1, 4), loadout({'bridge': 3})),
    ('dual50_gear_bridge', [0, 50, 0, 0, 50, 0], 1, (1, 4), loadout({}, 'control_graft')),
    ('dual50_bridged', [0, 50, 0, 0, 50, 0], 1, (1, 4), loadout({'bridge': 3}, 'control_graft')),
    ('dual50_away', [0, 50, 0, 0, 50, 0], 0, (1, 4), loadout({'bridge': 3}, 'control_graft')),
    ('spread_six', [100 / 6] * 6, 1, None, loadout()),
    ('foreign60_charm', [0, 60, 0, 0, 0, 0], 0, None, loadout({}, 'control_lining')),
    ('foreign60_rare_charm', [0, 60, 0, 0, 0, 0], 0, None, loadout({}, 'control_lining_rare')),
    ('pure100_away_rare_charm', [0, 100, 0, 0, 0, 0], 0, None, loadout({}, 'control_lining_rare')),
    ('light20_home', [0, 20, 0, 0, 0, 0], 1, None, loadout()),
    ('light20_away', [0, 20, 0, 0, 0, 0], 4, None, loadout()),
    ('specialist80_home', [0, 80, 0, 0, 0, 0], 1, None, loadout()),
    ('specialist80_away', [0, 80, 0, 0, 0, 0], 4, None, loadout()),
    ('mixed60_20_fibre', [0, 60, 0, 0, 20, 0], 1, None, loadout()),
    ('mixed60_20_membrane', [0, 60, 0, 0, 20, 0], 4, None, loadout()),
    ('mixed60_20_granular', [0, 60, 0, 0, 20, 0], 3, None, loadout()),
]:
    rows.append({'scenario': label, **{k: round(v, 6) for k, v in context(a, world, pair, config).items()}})
with (OUT / 'scenarios.csv').open('w') as f:
    w = csv.DictWriter(f, fieldnames=rows[0].keys(), lineterminator='\n')
    w.writeheader(); w.writerows(rows)


def sortie_step(a, grade, resistance, sites):
    """Assume four saturated minutes, one-second input steps, then eligible nodes."""
    weights = input_weights(0, 0, 3 if sites else 0, {0})
    for _ in range(240):
        a = add(a, weights, P['rate_' + grade] * resistance / 60)
    for _ in range(sites):
        a = add(a, weights, P['active_uptake_points'], active=True)
    return a


def sorties_to(a, target, grade, resistance, sites):
    for count in range(1, 501):
        a = sortie_step(a, grade, resistance, sites)
        if a[0] >= target - 1e-9:
            return count
    raise AssertionError('bounded progression fixture did not reach target')


progress = []
for grade in ['low', 'medium', 'severe']:
    for resistance in [1, .32]:
        for sites in [0, 1, 3]:
            clean = sortie_step([0] * 6, grade, resistance, sites)
            replaced = sortie_step([0, 100, 0, 0, 0, 0], grade, resistance, sites)
            progress.append(dict(
                grade=grade, resistance_factor=resistance, full_minutes=4, natural_step_seconds=1,
                active_sites=sites, uptake_rank=3 if sites else 0, input_family='world_equals_target',
                gain_from_clean_first_sortie=round(sum(clean), 4),
                sorties_clean_to_target30=sorties_to([0] * 6, 30, grade, resistance, sites),
                target_gain_from_full_foreign_first_sortie=round(replaced[0], 4),
                sorties_full_foreign_to_target60=sorties_to([0, 100, 0, 0, 0, 0], 60, grade, resistance, sites)))
with (OUT / 'progression.csv').open('w') as f:
    w = csv.DictWriter(f, fieldnames=progress[0].keys(), lineterminator='\n')
    w.writeheader(); w.writerows(progress)

rng = random.Random(20261024)
for i in range(500):
    a = [rng.random() for _ in range(6)]
    total = 100 if i % 3 == 0 else rng.uniform(0, 100)
    a = [v / sum(a) * total for v in a]
    weights = [rng.random() for _ in range(6)]
    weights = [v / sum(weights) for v in weights]
    amount = rng.uniform(0, 10)
    anchor = i % 6
    protected = min(a[anchor], P['anchor_cap'])
    out = add(a, weights, amount, i % 2 == 0, anchor, P['anchor_cap'])
    assert abs(sum(out) - min(100, sum(a) + amount)) < 1e-8
    assert min(out) >= -1e-8 and sum(out) <= 100 + 1e-8 and out[anchor] >= protected - 1e-8
    assert max(abs(x - y) for x, y in zip(a, add(a, weights, 0))) < 1e-8
    ctx = context(a, anchor, (anchor, (anchor + 1) % 6), loadout({'bridge': 3}, 'control_graft'))
    assert 0 <= ctx['compatible'] <= sum(a) + 1e-8 and 0 <= ctx['foreign'] <= 100
    assert .55 <= ctx['saturated_radius'] <= .9 + 1e-8 and .81 <= ctx['saturated_speed'] <= .9 + 1e-8
    # Family ordering must not change a simultaneous transaction.
    assert all(abs(x - y) < 1e-8 for x, y in zip(reversed(out), add(list(reversed(a)), list(reversed(weights)), amount, i % 2 == 0, 5 - anchor, P['anchor_cap'])))

# Redirection does not erase the foreign environment or create mass/adaptation.
w = input_weights(1, 0, 3, {0})
out = add([100, 0, 0, 0, 0, 0], w, 2, active=True)
assert abs(out[0] - 98.9) < 1e-9 and abs(out[1] - 1.1) < 1e-9
assert add([100, 0, 0, 0, 0, 0], input_weights(0, 0, 3, {0}), 2, True) == [100, 0, 0, 0, 0, 0]
try:
    input_weights(1, 0, 3, set())
    raise AssertionError('unexperienced family admitted')
except ValueError:
    pass
assert context([100, 0, 0, 0, 0, 0], 1, (0, 1), loadout({'bridge': 3}, 'control_graft'))['compatible'] == 0
assert context([50, 50, 0, 0, 0, 0], 0, (0, 1), loadout({'bridge': 3}, 'control_graft'))['compatible'] == 75
assert abs(context([50, 14.99, 0, 0, 0, 0], 0, (0, 1), loadout({'bridge': 3}, 'control_graft'))['compatible'] - 57.495) < 1e-8
light = context([0, 0, 0, 0, 20, 0], 4)
mixed = context([0, 60, 0, 0, 20, 0], 4)
assert light['compatible'] == mixed['compatible'] == 20
assert light['saturated_radius'] == mixed['saturated_radius']
assert light['foreign'] == 0 and abs(mixed['foreign'] - 60) < 1e-8
relieved = context([0, 60, 0, 0, 0, 0], 0, config=loadout({}, 'control_lining_rare'))
assert relieved['foreign'] == 60 and relieved['compatible'] == 0
assert abs(relieved['pollution_multiplier'] - 1.225) < 1e-9
assert abs(relieved['foreign_speed_multiplier'] - .955) < 1e-9
assert abs(relieved['attack_multiplier'] - .9325) < 1e-9
max_foreign = context([0, 100, 0, 0, 0, 0], 0, config=loadout({}, 'control_lining_rare'))
assert max_foreign['pollution_multiplier'] > 1 and max_foreign['foreign_speed_multiplier'] < 1 and max_foreign['attack_multiplier'] < 1
carry = 0
extra = 0
for _ in range(5):
    raw = carry + P['matched_kindling_bonus']
    n = math.floor(raw + 1e-9)
    extra += n
    carry = raw - n
assert extra == 1 and abs(carry) < 1e-8
worlds = list(csv.DictReader((ROOT / 'data/rift-native-worlds.csv').open()))
assert len(worlds) == 108 and {w['family'] for w in worlds} == set(F)
summary = {
    'design_only': True, 'random_arithmetic_cases': 500, 'contexts': len(rows),
    'progression_assumptions': len(progress), 'world_family_mapping': 108,
    'technique_tracks': 5, 'technique_ranks': len(TECH),
    'rank_cost_kindling_total': sum(int(r['cost_kindling']) for r in TECH.values()),
    'equipment_rows': len(GEAR), 'local_rank_prerequisites': True, 'cumulative_not_additive_rank_values': True,
    'abilities_work_without_equipment': True, 'equipment_works_without_abilities': True, 'one_passive_slot': True,
    'targeted_healing_first_rank': 3, 'targeted_healing_both_max': 7.2,
    'uptake_does_not_set_pollution_full': 'proposal key removed; runtime not implemented',
    'simultaneous_vector_mass_caps_and_anchor': True, 'family_order_invariant': True,
    'pure_target100_foreign_input2_redirect45': [98.9, 1.1],
    'bridge_no_free_family': True, 'fractional_yield': True, 'matching_and_foreign_coexist': True,
    'foreign_relief_preserves_body_and_remaining_cost': True,
    'progression_uses_transaction_recurrence': True,
    'limitations': [
        'Not runtime tests or gameplay simulation; no game, browser or saves loaded',
        'Costs and prerequisites are checked structurally; progression economy is not validated',
        'Four saturated minutes in one-second steps, followed by all active nodes, are fixture assumptions; not observed trip timing',
        'Progression table assumes input target equals visited world, no healing, no anchor and repeated visits; it is not a guarantee for other routes or builds',
        'Historical natural-exposure provenance and frozen target persistence are supplied as fixture inputs, not verified against a runtime',
        'No healing economy / mortality / loot probability / equipment supply simulation',
        'No proof of fun, visual quality, GPU cost or balance',
    ],
}
(OUT / 'checks.json').write_text(json.dumps(summary, ensure_ascii=False, indent=2) + '\n')
print(json.dumps(summary, ensure_ascii=False))
