"""Build head-local costume geometry. Run with Blender --background --python."""
from math import sin, cos, pi, sqrt
from pathlib import Path
import bpy
from mathutils import Vector

OUT = Path(__file__).resolve().parents[1] / "public/assets/humans/fighter-heads.glb"
bpy.ops.wm.read_factory_settings(use_empty=True)

def strand(points, radii, rgb, sides=5):
    start = len(vertices)
    points = list(map(Vector, points))
    for i, (point, radius) in enumerate(zip(points, radii)):
        tangent = (points[min(i + 1, len(points)-1)] - points[max(i-1, 0)]).normalized()
        if i == 0:
            axis = Vector((1, 0, 0)) if abs(tangent.x) < .85 else Vector((0, 1, 0))
        axis = (axis - tangent * tangent.dot(axis)).normalized()
        cross = tangent.cross(axis)
        for j in range(sides):
            a = j * 2*pi/sides
            x, y, z = point + radius * (axis*cos(a) + cross*sin(a))
            vertices.append((x, -z, y))
            colors.append((*[v*(.76+.24*cos(a)) for v in rgb], 1))
            if i:
                k = start+i*sides+j
                m = start+i*sides+(j+1)%sides
                faces.append((k-sides, m-sides, m, k))

def beard(long, rgb):
    for i in range(29):
        a = (i-14)*.099
        x, z = .082*sin(a), .095*cos(a)+.006
        y = .034+.047*abs(sin(a)) + .003*cos(i*2)
        strand([(x,y,z),(x*.99,y-.024,z+.004),(x*.85,.008,z*.97),
                (x*.67,-long+.027*abs(sin(a))+.003*cos(i*2),z*.83)],
               [.006,.012,.011,.002],tuple(c*(.85+.13*cos(i)) for c in rgb))

def scalp(a,p):
    return Vector((.097*sin(p)*sin(a), .191+.083*cos(p), -.006+.110*sin(p)*cos(a)))

for name in ("inferno","frost","volt","terra","zephyr","umbra"):
    vertices, colors, faces = [], [], []
    if name in ("inferno","volt"):
        curl = name == "inferno"
        count = 80 if curl else 58
        for i in range(count):
            a = i*2.399963
            p = sqrt((i+.5)/count)*(1.42+.48*(1-cos(a)))
            root = scalp(a,p)
            n = Vector((sin(a)*sin(p),cos(p),cos(a)*sin(p)))
            side = Vector((cos(a),0,-sin(a)))
            up = n.cross(side)
            if curl:
                points = [root+n*(.003+.009*sin(pi*j/7)) +
                          .012*(side*cos(j*.94)+up*sin(j*.94)) for j in range(8)]
                strand(points,[.005,.008,.009,.009,.009,.008,.006,.003],
                       (.108+.025*cos(i),.046,.021),4)
            else:
                strand([root-.005*n,root+.013*n,root+.032*n+side*.01+Vector((.008,.009,-.008))],
                       [.014,.012,.0008],(.031,.024,.029))
        if curl:
            beard(.015,(.085,.036,.017))
    elif name in ("zephyr","frost","terra"):
        for i in range(40):
            a = i*2.399963
            p = .23+1.04*sqrt((i+.5)/40)
            root = scalp(a,p)
            s = 1 if sin(a)>0 else -1
            if name == "terra":
                end = Vector((.107*sin(a),.033+.026*cos(i),-.026+.089*cos(a)))
                if cos(a)>.42:
                    end.x = s*(.084+.021*abs(sin(a)))
                middle = scalp(a,1.56)
                middle.x *= 1.12
                if cos(a)>.25:
                    middle.x = s*(.090+.014*abs(sin(a)))
                    middle.z *= .66
                    end.y -= .045
                strand([root,scalp(a,p+.25),middle,(middle+end)*.5+Vector((s*.007,0,0)),end],
                       [.009,.015,.014,.013,.009],(.036,.107+.02*cos(i),.043),6)
            else:
                wind = name=="zephyr"
                end = scalp(a+s*.64,1.75 if wind else 1.47)
                end += Vector((s*(.017 if wind else .007),-.025 if wind else 0,-.009))
                if wind and cos(a)<.55:
                    end.y -= .123
                crest = scalp(a+s*.24,p+.15)+Vector((0,.020 if wind else .012,.006))
                rgb = (.67,.77,.79) if wind else (.58,.73,.84)
                strand([root,crest,scalp(a+s*.5,p+.48),end],
                       [.005,.012,.009,.001],tuple(v*(.81+.18*cos(i)) for v in rgb),5)
        if name=="terra":
            beard(.044,(.026,.12,.045))
    else:
        # The hood supplies the silhouette. Two narrow iris highlights catch the light.
        for s in (-1,1):
            strand([(s*.024,.112,.100),(s*.033,.114,.103),(s*.041,.116,.098)],
                   [.001,.0032,.0008],(.40,.23,.83),6)
    mesh=bpy.data.meshes.new(name)
    mesh.from_pydata(vertices,[],faces)
    mesh.update()
    attr=mesh.color_attributes.new(name="Color",type="FLOAT_COLOR",domain="POINT")
    attr.data.foreach_set("color",[v for rgba in colors for v in rgba])
    for poly in mesh.polygons:
        poly.use_smooth=True
    obj=bpy.data.objects.new(name,mesh)
    bpy.context.collection.objects.link(obj)
bpy.ops.export_scene.gltf(filepath=str(OUT),export_format="GLB",export_vertex_color="ACTIVE",
                          export_all_vertex_colors=True,export_materials="NONE")
# Package the Blender mesh on the original Head joint. Copy the source glTF
# accessors verbatim so importing/exporting the armature cannot resample clips.
import json
import struct
from mathutils import Matrix, Quaternion

def unpack(path):
    data = path.read_bytes()
    length = struct.unpack_from("<I", data, 12)[0]
    return json.loads(data[20:20+length]), bytearray(data[28+length:])

def local_matrix(node):
    if "matrix" in node:
        return Matrix([node["matrix"][i:i+4] for i in range(0,16,4)]).transposed()
    x,y,z,w = node.get("rotation",(0,0,0,1))
    return Matrix.LocRotScale(Vector(node.get("translation",(0,0,0))),
                              Quaternion((w,x,y,z)), Vector(node.get("scale",(1,1,1))))

def rigged_head(name, primitive, exported, payload):
    female = name in ("umbra","zephyr")
    rig, binary = unpack(OUT.parent / ("woman-rigged.glb" if female else "man-rigged.glb"))
    def copy_accessor(index):
        accessor = exported["accessors"][index].copy()
        view = exported["bufferViews"][accessor["bufferView"]].copy()
        offset = view.get("byteOffset",0)
        view["byteOffset"] = len(binary)
        binary.extend(payload[offset:offset+view["byteLength"]])
        binary.extend(bytes(-len(binary)%4))
        accessor["bufferView"] = len(rig["bufferViews"])
        rig["bufferViews"].append(view)
        rig["accessors"].append(accessor)
        return len(rig["accessors"])-1
    part = {"attributes":{k:copy_accessor(i) for k,i in primitive["attributes"].items()},
            "indices":copy_accessor(primitive["indices"])}
    nodes = rig["nodes"]
    head = next(i for i,n in enumerate(nodes) if n.get("name")=="Head")
    parents = {child:i for i,n in enumerate(nodes) for child in n.get("children",[])}
    world = local_matrix(nodes[head])
    ancestor = head
    while ancestor in parents:
        ancestor = parents[ancestor]
        world = local_matrix(nodes[ancestor]) @ world
    scale = .934 if female else 1
    anchor = Matrix.Translation(world.translation+Vector((0,0,.016*scale))) @ Matrix.Scale(scale,4)
    local = (world.inverted() @ anchor).transposed()
    nodes[head].setdefault("children",[]).append(len(nodes))
    nodes.append({"name":"HeadDetails","mesh":len(rig["meshes"]),
                  "matrix":[v for row in local for v in row]})
    rig["meshes"].append({"name":name,"primitives":[part]})
    rig["buffers"][0]["byteLength"] = len(binary)
    metadata = json.dumps(rig,separators=(",",":")).encode()
    metadata += b" " * (-len(metadata)%4)
    header = struct.pack("<4sIIII",b"glTF",2,28+len(metadata)+len(binary),len(metadata),0x4e4f534a)
    dest = OUT.parent / (name+".glb")
    dest.write_bytes(header+metadata+struct.pack("<II",len(binary),0x004e4942)+binary)

exported, payload = unpack(OUT)
for mesh in exported["meshes"]:
    rigged_head(mesh["name"],mesh["primitives"][0],exported,payload)
OUT.unlink()
