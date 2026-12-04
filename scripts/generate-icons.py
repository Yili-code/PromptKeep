"""Generate opaque monochrome PWA PNG icons using only Python's standard library."""
import math, pathlib, struct, zlib

ROOT = pathlib.Path(__file__).resolve().parents[1] / 'public' / 'icons'
ROOT.mkdir(parents=True, exist_ok=True)

def segment_distance(x, y, a, b):
    dx, dy = b[0]-a[0], b[1]-a[1]
    t = max(0, min(1, ((x-a[0])*dx+(y-a[1])*dy)/(dx*dx+dy*dy)))
    return math.hypot(x-a[0]-t*dx, y-a[1]-t*dy)

def icon(size, name):
    points = [(.29,.36),(.5,.25),(.71,.36),(.5,.47),(.29,.36)]
    segments = list(zip(points, points[1:]))
    for height in (.48,.60):
        points = [(.29,height),(.5,height+.11),(.71,height)]
        segments += list(zip(points,points[1:]))
    raw = bytearray()
    for y in range(size):
        raw.append(0)
        for x in range(size):
            distance = min(segment_distance((x+.5)/size,(y+.5)/size,a,b) for a,b in segments)
            blend = max(0,min(1,(.016-distance)*size+.5))
            raw.extend(round(c*(1-blend)+250*blend) for c in (9,9,11))
    def chunk(kind, data):
        return struct.pack('>I',len(data))+kind+data+struct.pack('>I',zlib.crc32(kind+data)&0xffffffff)
    out = b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR',struct.pack('>IIBBBBB',size,size,8,2,0,0,0))+chunk(b'IDAT',zlib.compress(bytes(raw),9))+chunk(b'IEND',b'')
    (ROOT/name).write_bytes(out)
    print(name,size,len(out))

for size,name in [(192,'icon-192.png'),(512,'icon-512.png'),(512,'maskable-512.png'),(180,'apple-touch-icon.png')]:
    icon(size,name)
