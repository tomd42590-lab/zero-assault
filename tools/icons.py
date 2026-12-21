"""Rasterize the in-house stripe monogram; stdlib only."""
import struct, zlib, pathlib

def png(n):
    def chunk(kind, data):
        return struct.pack('!I',len(data))+kind+data+struct.pack('!I',zlib.crc32(kind+data))
    def point(x, y):
        v=(y/n-.5)*80+24; u=(x/n-.5)*80+32
        if (3<=v<14 and 12-(v-3)*.8<=u<=62-(v-3)) or (19<=v<34 and 24-(v-19)<=u<=46-(v-19)*1.26) or (37<=v<46 and 7-(v-37)*.75<=u<=56-(v-37)*.9): return bytes((209,252,80))
        return bytes((10,24,35))
    raw=b''.join(b'\x00'+b''.join(point(x,y) for x in range(n)) for y in range(n))
    data=b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR',struct.pack('!2I5B',n,n,8,2,0,0,0))+chunk(b'IDAT',zlib.compress(raw,9))+chunk(b'IEND',b'')
    pathlib.Path(f'public/zero-{n}.png').write_bytes(data)
for n in (180,192,512): png(n)
