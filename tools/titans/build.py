"""Build after the concept and illustrated views have been archived. See README."""

import argparse
import csv
import importlib
import json
import sys
from pathlib import Path

import bpy

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
sys.dont_write_bytecode = True
sys.path.insert(0, str(HERE))
from finish import save, shade
from sculpt import animate, bind, export, sculpt


def references(kind):
    paths = []
    dates = []
    for stage, revision, name in [("concept", "01", "concept.png"), ("views", "02", "design.png")]:
        folder = ROOT / "docs/art/workshop" / f"titan-{kind}-{stage}-{revision}"
        record = json.loads((folder / "record.json").read_text())
        assert record["model"] == "titan/" + kind and record["stage"] == stage and not record.get("legacy")
        assert name in [f["file"] for f in record["files"]]
        if stage == "views":
            assert record["basedOn"] == f"titan-{kind}-concept-01"
        image = folder / name
        assert image.is_file()
        dates.append(record["date"])
        paths.append(image)
    assert dates[0] < dates[1]
    return paths


def make(rule, folder):
    kind = rule["kind"]
    paths = references(kind)
    folder.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    module = importlib.import_module(kind)
    model = module.shape(rule["name"])
    meshes = sculpt(model)
    export(folder / "body.glb", meshes)
    rig = bind(model, meshes)
    export(folder / "rig.glb", meshes, rig)
    animate(model, rig, int(rule["windupMs"]) / 1000, int(rule["spacingMs"]) / 1000, module.motion)
    export(folder / "animation.glb", meshes, rig, animated=True)
    materials = shade(model, meshes)
    export(folder / "final.glb", meshes, rig, animated=True, finished=True)
    save(folder / (kind + ".blend"), model, rig, materials, paths)
    print(
        "DONE",
        kind,
        len(model.bones),
        "bones",
        sum(len(o.data.loop_triangles) for o in meshes),
        "triangles",
        flush=True,
    )


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--out", type=Path, required=True)
    parser.add_argument("kinds", nargs="*")
    args = parser.parse_args(sys.argv[sys.argv.index("--") + 1 :])
    with (ROOT / "data/rift-titans.csv").open() as stream:
        rules = {rule["kind"]: rule for rule in csv.DictReader(stream)}
    for name in args.kinds or rules:
        make(rules[name], args.out.resolve() / name)
