
import bpy, numpy as np, sys
a, b, o = sys.argv[sys.argv.index('--') + 1:]
A = bpy.data.images.load(a); B = bpy.data.images.load(b)
pa = np.array(A.pixels[:]).reshape(A.size[1], A.size[0], 4); pb = np.array(B.pixels[:]).reshape(B.size[1], B.size[0], 4)
gap = np.ones((pa.shape[0], 12, 4)); gap[..., :3] = 0.15
out = np.concatenate([pa, gap, pb], axis=1)
im = bpy.data.images.new("s", out.shape[1], out.shape[0]); im.pixels.foreach_set(out.astype(np.float32).ravel()); im.filepath_raw = o; im.file_format = 'PNG'; im.save()
