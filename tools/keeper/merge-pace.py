"""Append the two stage-8 gaits to the archived, textured keeper GLB."""
import argparse
from functools import lru_cache
import json
from pathlib import Path
import struct


ARCHIVE = Path(__file__).resolve().parents[2] / 'docs/art/workshop/keeper-review-01/keeper.glb'
GAITS = ('慢走', '跑步')


def read_glb(path):
    raw = path.read_bytes()
    magic, version, size, length, kind = struct.unpack_from('<4sIII4s', raw)
    if (magic, version, size, kind) != (b'glTF', 2, len(raw), b'JSON'):
        raise ValueError(f'{path}: expected a GLB 2.0 file')
    end = 20 + length
    doc = json.loads(raw[20:end])
    size, kind = struct.unpack_from('<I4s', raw, end)
    buffer, = doc['buffers']
    used = buffer['byteLength']
    if kind != b'BIN\0' or end + 8 + size != len(raw) or not 0 <= size - used <= 3 or 'uri' in buffer:
        raise ValueError(f'{path}: expected one embedded buffer')
    return doc, bytearray(raw[end + 8:end + 8 + used])


def write_glb(path, doc, data):
    doc['buffers'][0]['byteLength'] = len(data)
    header = json.dumps(doc, ensure_ascii=False, separators=(',', ':')).encode()
    header += b' ' * (-len(header) % 4)
    data += bytes(-len(data) % 4)
    with path.open('wb') as out:
        out.write(struct.pack('<4sIII4s', b'glTF', 2, 28 + len(header) + len(data), len(header), b'JSON'))
        out.write(header)
        out.write(struct.pack('<I4s', len(data), b'BIN\0'))
        out.write(data)


def merge(source, output):
    if output.resolve() in (ARCHIVE.resolve(), source.resolve()):
        raise ValueError('Choose an output distinct from the archive and stage-8 file')
    dst, data = read_glb(ARCHIVE)
    src, binary = read_glb(source)
    joints = {dst['nodes'][i]['name']: i for i in dst['skins'][0]['joints']}
    takes = {clip['name']: clip for clip in src['animations']}

    # Blender shares time arrays and constant tracks across bones and actions.
    # Only follow the views reachable from the two clips, never the stage-8 mesh.
    @lru_cache(None)
    def copy_view(index):
        view = src['bufferViews'][index].copy()
        start = view.get('byteOffset', 0)
        end = start + view['byteLength']
        if view['buffer'] != 0 or not 0 <= start < end <= len(binary):
            raise ValueError(f'Invalid buffer view {index}')
        data.extend(bytes(-len(data) % 4))
        view['byteOffset'] = len(data)
        data.extend(binary[start:end])
        dst['bufferViews'].append(view)
        return len(dst['bufferViews']) - 1

    @lru_cache(None)
    def copy_accessor(index):
        item = src['accessors'][index].copy()
        if 'sparse' in item:
            raise ValueError('Expected dense Blender animation tracks')
        item['bufferView'] = copy_view(item['bufferView'])
        dst['accessors'].append(item)
        return len(dst['accessors']) - 1

    for name in GAITS:
        clip = takes[name]
        for channel in clip['channels']:
            target = channel['target']
            bone = src['nodes'][target['node']]['name']
            target['node'] = joints[bone]
        for sampler in clip['samplers']:
            sampler['input'] = copy_accessor(sampler['input'])
            sampler['output'] = copy_accessor(sampler['output'])
        dst['animations'].append(clip)
    write_glb(output, dst, data)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', type=Path, help='Stage-8 pace.glb')
    parser.add_argument('output', type=Path, help='Runtime keeper-v3.glb')
    args = parser.parse_args()
    merge(args.source, args.output)
