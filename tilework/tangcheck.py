
import json, struct, os
D = r"C:\Users\luke\AppData\Roaming\creator-hub\Scenes\dcl-labyrinthia\assets\models\tiles32"
out = open(r"C:\Users\luke\AppData\Roaming\creator-hub\Scenes\dcl-labyrinthia\tilework\tangcheck.txt", "w")
for f in sorted(os.listdir(D)):
    if not f.endswith('.glb'): continue
    b = open(os.path.join(D, f), 'rb').read(); jl, _ = struct.unpack('<II', b[12:20]); js = json.loads(b[20:20+jl])
    for node in js['nodes']:
        if node.get('name') == 'body':
            out.write("%s body: %s\n" % (f, sorted(js['meshes'][node['mesh']]['primitives'][0]['attributes'].keys())))
out.write("images: %s\n" % [i.get('name') for i in js.get('images', [])])
out.close()
