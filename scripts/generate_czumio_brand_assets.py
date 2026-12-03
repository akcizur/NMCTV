#!/usr/bin/env python3
"""Generate the Czumio icon family used by desktop, Android and iOS builds."""
from __future__ import annotations

import io
import math
import struct
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont, ImageFilter

ROOT = Path(__file__).resolve().parents[1]
PALETTES = {
    "original": ((106, 113, 255), (54, 222, 222)),
    "arctic_blue": ((69, 173, 247), (64, 226, 244)),
    "copper": ((221, 130, 84), (249, 191, 111)),
    "emerald": ((40, 175, 140), (109, 222, 169)),
    "graphite": ((114, 139, 173), (201, 218, 237)),
    "rose_gold": ((204, 112, 155), (245, 188, 165)),
    "gold": ((212, 167, 76), (250, 223, 142)),
}


def blend(a: tuple[int, int, int], b: tuple[int, int, int], t: float) -> tuple[int, int, int]:
    return tuple(round(a[i] * (1 - t) + b[i] * t) for i in range(3))


def font(size: int) -> ImageFont.ImageFont:
    candidates = [
        "C:/Windows/Fonts/segoeuib.ttf",
        "C:/Windows/Fonts/arialbd.ttf",
        "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
        "/System/Library/Fonts/Supplemental/Arial Bold.ttf",
    ]
    for candidate in candidates:
        try:
            return ImageFont.truetype(candidate, size)
        except OSError:
            pass
    return ImageFont.load_default()


def make_icon(size: int, palette: str = "original", transparent: bool = False) -> Image.Image:
    scale = 2 if size < 256 else 1
    n = size * scale
    accent_a, accent_b = PALETTES.get(palette, PALETTES["original"])
    image = Image.new("RGBA", (n, n), (0, 0, 0, 0))
    draw = ImageDraw.Draw(image)

    margin = int(n * 0.045)
    radius = int(n * 0.245)
    if not transparent:
        background = (11, 15, 31, 255)
        draw.rounded_rectangle((margin, margin, n - margin - 1, n - margin - 1),
                               radius=radius, fill=background)

    # A quiet radial halo gives the mark depth without a glossy app-button look.
    halo = Image.new("RGBA", (n, n), (0, 0, 0, 0))
    hd = ImageDraw.Draw(halo)
    hd.ellipse((n * .16, n * .10, n * .84, n * .78), fill=(*accent_a, 45))
    halo = halo.filter(ImageFilter.GaussianBlur(max(2, int(n * .11))))
    image.alpha_composite(halo)

    # C-shaped ring. Its opening points to the right, toward the play glyph.
    mask = Image.new("L", (n, n), 0)
    md = ImageDraw.Draw(mask)
    box = (n * .22, n * .22, n * .78, n * .78)
    md.arc(box, start=48, end=312, fill=255, width=max(5, int(n * .095)))
    grad = Image.new("RGBA", (n, n), (0, 0, 0, 0))
    px = grad.load()
    for x in range(n):
        color = blend(accent_a, accent_b, x / max(1, n - 1))
        for y in range(n):
            px[x, y] = (*color, 255)
    grad.putalpha(mask)
    image.alpha_composite(grad)

    # Minimal forward-play triangle, optically centred in the opening of the C.
    tri = Image.new("RGBA", (n, n), (0, 0, 0, 0))
    td = ImageDraw.Draw(tri)
    td.polygon([
        (n * .43, n * .365),
        (n * .64, n * .50),
        (n * .43, n * .635),
    ], fill=(246, 249, 255, 255))
    image.alpha_composite(tri)
    if scale > 1:
        image = image.resize((size, size), Image.Resampling.LANCZOS)
    return image


def make_wordmark(width: int, height: int, palette: str) -> Image.Image:
    canvas = Image.new("RGBA", (width, height), (0, 0, 0, 0))
    mark_size = int(height * .82)
    mark = make_icon(mark_size, palette, transparent=True)
    canvas.alpha_composite(mark, (0, (height - mark_size) // 2))
    draw = ImageDraw.Draw(canvas)
    f = font(int(height * .46))
    text = "Czumio"
    box = draw.textbbox((0, 0), text, font=f)
    text_h = box[3] - box[1]
    draw.text((int(mark_size * 1.16), (height - text_h) / 2 - box[1]),
              text, font=f, fill=(246, 247, 252, 255))
    return canvas


def make_icns(image: Image.Image, destination: Path) -> None:
    specs = [
        ("icp4", 16), ("icp5", 32), ("icp6", 64),
        ("ic07", 128), ("ic08", 256), ("ic09", 512), ("ic10", 1024),
    ]
    chunks = []
    for tag, size in specs:
        frame = image.resize((size, size), Image.Resampling.LANCZOS)
        stream = io.BytesIO()
        frame.save(stream, format="PNG")
        data = stream.getvalue()
        chunks.append(tag.encode("ascii") + struct.pack(">I", len(data) + 8) + data)
    payload = b"".join(chunks)
    destination.write_bytes(b"icns" + struct.pack(">I", len(payload) + 8) + payload)


def save_family(path: Path, palette: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    original = Image.open(path).convert("RGBA") if path.exists() else None
    size = original.size if original else (512, 512)
    transparent = "transparent" in path.stem
    make_icon(max(size), palette, transparent).resize(size, Image.Resampling.LANCZOS).save(path, "PNG")


def main() -> None:
    desktop = ROOT / "composeApp/src/desktopMain/resources/icons"
    master = make_icon(1024)
    desktop.mkdir(parents=True, exist_ok=True)
    master.save(desktop / "czumio-app-icon-transparent.png", "PNG")
    master.save(desktop / "czumio-app-icon-transparent.ico", format="ICO",
                sizes=[(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)])
    make_icns(master, desktop / "czumio-app-icon-transparent.icns")

    # Refresh the theme-selectable app icons and wordmarks used by Compose UI.
    drawable = ROOT / "composeApp/src/commonMain/composeResources/drawable"
    for path in drawable.glob("app_icon_*.png"):
        theme = next((name for name in PALETTES if name in path.stem), "original")
        icon = make_icon(512, theme, "transparent" in path.stem)
        icon.save(path, "PNG")
    for path in drawable.glob("app_logo_wordmark*.png"):
        theme = next((name for name in PALETTES if name in path.stem), "original")
        try:
            old = Image.open(path)
            size = old.size
        except OSError:
            size = (960, 240)
        make_wordmark(size[0], size[1], theme).save(path, "PNG")

    # Replace launcher and splash marks in every Android density bucket.
    for path in (ROOT / "composeApp/src/androidMain/res").rglob("*.webp"):
        if path.name.startswith("ic_launcher") or path.name.startswith("ic_splash_logo"):
            try:
                old = Image.open(path)
                size = old.size
                transparent = path.name.endswith("_foreground.webp")
                icon = make_icon(max(size), "original", transparent=transparent)
                icon.resize(size, Image.Resampling.LANCZOS).save(path, "WEBP", lossless=True, quality=100)
            except OSError:
                continue

    # Store icons, including the default iOS app icon and appearance variants.
    assets = ROOT / "iosApp/iosApp/Assets.xcassets"
    if assets.exists():
        for path in assets.glob("AppIcon*.appiconset/app-icon-1024.png"):
            asset_name = path.parent.name.lower().replace("_", "").replace("-", "").replace(" ", "")
            theme = next((name for name in PALETTES if name.replace("_", "") in asset_name), "original")
            make_icon(1024, theme).save(path, "PNG")

    print("Czumio brand icons generated for desktop, Android, iOS and Compose resources.")


if __name__ == "__main__":
    main()
