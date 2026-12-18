import math
import os
import struct
import zlib


def write_png(path: str, width: int, height: int, rgba_bytes: bytearray) -> None:
    def chunk(tag: bytes, data: bytes) -> bytes:
        return (
            struct.pack("!I", len(data))
            + tag
            + data
            + struct.pack("!I", zlib.crc32(tag + data) & 0xFFFFFFFF)
        )

    raw_rows = bytearray()
    stride = width * 4
    for y in range(height):
        raw_rows.append(0)
        raw_rows.extend(rgba_bytes[y * stride : (y + 1) * stride])

    ihdr = struct.pack("!IIBBBBB", width, height, 8, 6, 0, 0, 0)
    idat = zlib.compress(bytes(raw_rows), 9)
    png = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", idat) + chunk(b"IEND", b"")
    with open(path, "wb") as f:
        f.write(png)


def dist_point_to_seg(px: float, py: float, ax: float, ay: float, bx: float, by: float) -> float:
    vx, vy = bx - ax, by - ay
    l2 = vx * vx + vy * vy
    if l2 <= 1e-9:
        return math.hypot(px - ax, py - ay)
    t = max(0.0, min(1.0, ((px - ax) * vx + (py - ay) * vy) / l2))
    return math.hypot(px - (ax + vx * t), py - (ay + vy * t))


def render_icon(size: int) -> bytearray:
    buf = bytearray(size * size * 4)
    # Bezier curve control points normalized 0..1
    p0 = (0.50, 0.80)
    p1 = (0.82, 0.65)
    p2 = (0.82, 0.35)
    p3 = (0.50, 0.20)
    curve_pts = []
    for i in range(65):
        t = i / 64.0
        mt = 1.0 - t
        cx = (mt**3) * p0[0] + 3 * (mt**2) * t * p1[0] + 3 * mt * (t**2) * p2[0] + (t**3) * p3[0]
        cy = (mt**3) * p0[1] + 3 * (mt**2) * t * p1[1] + 3 * mt * (t**2) * p2[1] + (t**3) * p3[1]
        curve_pts.append((cx * size, cy * size))

    laser_y = 0.50 * size
    laser_ax = 0.18 * size
    laser_bx = 0.72 * size
    thief_x, thief_y = 0.50 * size, 0.20 * size

    for y in range(size):
        for x in range(size):
            r, g, b = 7.0, 10.0, 18.0
            # Subtle radial background glow
            d_center = math.hypot(x - size * 0.5, y - size * 0.5) / (size * 0.5)
            bg_boost = max(0.0, 1.0 - d_center) * 14.0
            r += bg_boost * 0.4
            g += bg_boost * 0.8
            b += bg_boost * 1.4

            # Red laser beam + glow
            d_laser = dist_point_to_seg(x, y, laser_ax, laser_y, laser_bx, laser_y)
            glow_l = math.exp(-(d_laser * d_laser) / ((size * 0.045) ** 2))
            core_l = max(0.0, min(1.0, (size * 0.024 - d_laser) / (size * 0.008)))
            r = r * (1 - glow_l * 0.6) + 255.0 * (glow_l * 0.6)
            g = g * (1 - glow_l * 0.6) + 41.0 * (glow_l * 0.6)
            b = b * (1 - glow_l * 0.6) + 93.0 * (glow_l * 0.6)
            if core_l > 0:
                r = r * (1 - core_l) + 255.0 * core_l
                g = g * (1 - core_l) + 225.0 * core_l
                b = b * (1 - core_l) + 235.0 * core_l

            # Cyan heist arc
            d_arc = 1e9
            for k in range(len(curve_pts) - 1):
                ax, ay = curve_pts[k]
                bx, by = curve_pts[k + 1]
                d = dist_point_to_seg(x, y, ax, ay, bx, by)
                if d < d_arc:
                    d_arc = d
            glow_a = math.exp(-(d_arc * d_arc) / ((size * 0.048) ** 2))
            core_a = max(0.0, min(1.0, (size * 0.026 - d_arc) / (size * 0.008)))
            r = r * (1 - glow_a * 0.5) + 0.0 * (glow_a * 0.5)
            g = g * (1 - glow_a * 0.5) + 245.0 * (glow_a * 0.5)
            b = b * (1 - glow_a * 0.5) + 212.0 * (glow_a * 0.5)
            if core_a > 0:
                r = r * (1 - core_a) + 0.0 * core_a
                g = g * (1 - core_a) + 245.0 * core_a
                b = b * (1 - core_a) + 212.0 * core_a

            # Thief node
            d_thief = math.hypot(x - thief_x, y - thief_y)
            if d_thief <= size * 0.068:
                if d_thief >= size * 0.048:
                    r, g, b = 255.0, 255.0, 255.0
                else:
                    r, g, b = 0.0, 245.0, 212.0

            idx = (y * size + x) * 4
            buf[idx] = int(max(0, min(255, r)))
            buf[idx + 1] = int(max(0, min(255, g)))
            buf[idx + 2] = int(max(0, min(255, b)))
            buf[idx + 3] = 255
    return buf


def main() -> None:
    out_dir = os.path.join(os.path.dirname(os.path.dirname(__file__)), "public", "icons")
    os.makedirs(out_dir, exist_ok=True)
    for name, size in [
        ("apple-touch-icon.png", 180),
        ("icon-192.png", 192),
        ("icon-512.png", 512),
    ]:
        write_png(os.path.join(out_dir, name), size, size, render_icon(size))
        print(f"Generated {name} ({size}x{size})")


if __name__ == "__main__":
    main()
