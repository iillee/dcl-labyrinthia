
import json, sys
src, dst = sys.argv[1], sys.argv[2]
L = json.load(open(src))
for t in L["tiles"]:
    need = t["y"] / L["scale"] + 0.5
    d = next((v for v in (20, 45, 70, 100) if v >= need), 100)
    t["model"] = t["model"].replace("/tiles32/", "/tiles32_arch/").replace(".glb", "-lite-d%d.glb" % d)
json.dump(L, open(dst, "w"))
print(len(L["tiles"]))
