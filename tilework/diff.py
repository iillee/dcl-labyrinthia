
import bpy, numpy as np, os
D = r"C:\Users\luke\AppData\Roaming\creator-hub\Scenes\dcl-labyrinthia\docs"
def load(n):
    im = bpy.data.images.load(os.path.join(D, n)); return np.array(im.pixels[:]).reshape(im.size[1], im.size[0], 4)[..., :3]
for a, b in [("bump3-bump-light.png", "bump3-flat-light.png"), ("bump3-bump-medium.png", "bump3-flat-light.png"), ("bump3-bump-faint.png", "bump3-flat-light.png")]:
    try:
        A, B = load(a), load(b); d = np.abs(A - B)
        print(a, "mean diff %.5f max diff %.4f frac>0.01 %.4f frac>0.03 %.4f" % (d.mean(), d.max(), (d.max(-1) > 0.01).mean(), (d.max(-1) > 0.03).mean()))
    except Exception as e: print(a, "ERR", e)
