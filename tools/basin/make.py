"""Blender entry point. Re-use the common expedition rigs and the four proof exports."""

import argparse
from pathlib import Path
import sys
import bpy

HERE = Path(__file__).resolve().parent
sys.dont_write_bytecode = True
sys.path[:0] = [str(HERE), str(HERE.parent / "cinder")]
import build as wardrobe
import firing
import tarnish


def figure(role, out, proof):
    rig, body = wardrobe.template(role == "diver", tarnish.dye)
    rig["profile"] = "ruptured-film"
    kit = []
    __import__(role).build(kit)
    fresh = [f.file(rig) for f in kit]
    parts = body + fresh

    def export(file, stage):
        wardrobe.export(out / file, rig, parts, stage, figure="Crew", region="Ruptured Film")

    if not proof:
        for i, label in enumerate(("body", "rig", "cloth", "gear"), 3):
            export(label + ".glb", i)
    tarnish.finish(192 if proof else 512)
    firing.ambient(parts, fresh, 4 if proof else 15)
    export("proof.glb" if proof else "final.glb", 7)
    if not proof:
        wardrobe.save(rig, parts, out / (role + ".blend"))


def shoal(out, proof):
    import beasts, littoral

    bpy.ops.wm.read_factory_settings(use_empty=True)
    for species in (littoral.otter, littoral.crab):
        species().emit(4 if proof else 13, grade_key="basinGrade", eyes=tarnish.EYES)
    tarnish.finish(192 if proof else 448)
    bpy.data.materials[tarnish.EYES].name = "Marrow"
    bpy.context.view_layer.update()
    beasts.export_animals(out, proof, grade_key="basinGrade", region="Ruptured Film")


if __name__ == "__main__":
    cmd = argparse.ArgumentParser()
    cmd.add_argument("role", choices=("cantor", "diver", "beasts"))
    cmd.add_argument("--out", type=Path, required=True)
    cmd.add_argument("--proof", action="store_true")
    args = cmd.parse_args(sys.argv[sys.argv.index("--") + 1 :])
    out = args.out.resolve() / args.role
    out.mkdir(parents=True, exist_ok=True)
    if args.role == "beasts":
        shoal(out, args.proof)
    else:
        figure(args.role, out, args.proof)
