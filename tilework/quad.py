
import bpy, numpy as np, sys
a = sys.argv[sys.argv.index('--') + 1:]
ims = [bpy.data.images.load(p) for p in a[:4]]; o = a[4]
P = [np.array(i.pixels[:], dtype=np.float32).reshape(i.size[1], i.size[0], 4) for i in ims]
top = np.concatenate([P[2], P[3]], axis=1); bot = np.concatenate([P[0], P[1]], axis=1)
out = np.concatenate([bot, top], axis=0)
im = bpy.data.images.new("q", out.shape[1], out.shape[0]); im.pixels.foreach_set(out.ravel()); im.filepath_raw = o; im.file_format = 'PNG'; im.save()
