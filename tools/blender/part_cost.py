"""part_cost: what each part of a built car costs: triangles and exported vertices (corners that differ in normal,
UV or material), the two things a level's file size follows.

  blender -b tools/blender/out/<car>/<car>.blend -P tools/blender/part_cost.py

A meshopt-compressed level (export_game.py) came to about 5.5 bytes a vertex, 0.95 a triangle and 370 a primitive
(one per object and material) on the pickup: read the list before adding detail to a level a phone downloads.
"""
import bpy

tot = [0, 0]
for o in sorted(bpy.data.objects, key=lambda o: o.name):
    if o.type != 'MESH':
        continue
    me = o.data
    me.calc_loop_triangles()
    n = len(me.loop_triangles)
    uv = me.uv_layers.active.data if me.uv_layers.active else None
    seen = set()
    for p in me.polygons:
        for li in p.loop_indices:
            nm = me.corner_normals[li].vector
            seen.add((me.loops[li].vertex_index, round(nm.x, 3), round(nm.y, 3), round(nm.z, 3), p.material_index,
                      (round(uv[li].uv.x, 4), round(uv[li].uv.y, 4)) if uv else 0))
    tot[0] += n
    tot[1] += len(seen)
    print(f'TRI {o.name:36s} {n:7d} {len(seen):7d}')
print(f'TRI {"total":36s} {tot[0]:7d} {tot[1]:7d}')
