
import json, struct, glob, os
for a, b in [(r"C:\Users\luke\AppData\Roaming\creator-hub\Scenes\dcl-labyrinthia\tilework\tiles32_prev_glb4\tile32-ramp.glb", r"C:\Users\luke\AppData\Roaming\creator-hub\Scenes\dcl-labyrinthia\assets\models\tiles32\tile32-ramp.glb")]:
    for p in (a, b):
        d = open(p, "rb").read(); n = struct.unpack("<I", d[12:16])[0]; j = json.loads(d[20:20+n])
        print(os.path.basename(os.path.dirname(p)), [x.get("name") for x in j["nodes"]], [(m.get("name"), m.get("doubleSided"), m.get("pbrMetallicRoughness", {}).get("baseColorFactor")) for m in j["materials"]], [sorted(pr["attributes"].keys()) + [pr.get("material")] for me in j["meshes"] for pr in me["primitives"]])
