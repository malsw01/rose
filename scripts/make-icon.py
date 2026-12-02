import struct, zlib, pathlib
root = pathlib.Path(__file__).resolve().parents[1] / "build"
root.mkdir(exist_ok=True)

def png(w, h, fn):
    raw = bytearray()
    for y in range(h):
        raw.append(0)
        for x in range(w):
            raw.extend(fn(x, y))
    def chunk(tag, data):
        return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)
    ihdr = struct.pack(">IIBBBBB", w, h, 8, 6, 0, 0, 0)
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", zlib.compress(bytes(raw), 9)) + chunk(b"IEND", b"")

def pixel(x, y):
    cx, cy, r = 128, 128, 100
    dx, dy = x - cx, y - cy
    if dx * dx + dy * dy <= r * r:
        return (180, 16, 36, 255) if dy < 10 else (255, 49, 69, 255)
    return (12, 4, 8, 255)

data = png(256, 256, pixel)
(root / "icon.png").write_bytes(data)
# Vista ICO with an embedded PNG. Width 0 means 256.
header = struct.pack("<HHH", 0, 1, 1)
entry = struct.pack("<BBBBHHII", 0, 0, 0, 0, 1, 32, len(data), 6 + 16)
(root / "icon.ico").write_bytes(header + entry + data)
print("icon ok")
