"""CPU-based colour and tone transfer using CIELAB channel statistics."""
from math import sqrt
from pathlib import Path
from tempfile import NamedTemporaryFile
from threading import local

from PIL import Image, ImageCms, ImageOps

MAX_PIXELS = 25_000_000
SRGB = ImageCms.ImageCmsProfile(ImageCms.createProfile("sRGB"))
LAB = ImageCms.createProfile("LAB")
TRANSFORMS = local()


def lab_transforms():
    if not hasattr(TRANSFORMS, "pair"):
        TRANSFORMS.pair = (
            ImageCms.buildTransform(SRGB, LAB, "RGB", "LAB"),
            ImageCms.buildTransform(LAB, SRGB, "LAB", "RGB"),
        )
    return TRANSFORMS.pair


def load_image(path: Path) -> Image.Image:
    with Image.open(path) as source:
        if source.width * source.height > MAX_PIXELS:
            raise ValueError("L’immagine supera il limite di 25 megapixel.")
        oriented = ImageOps.exif_transpose(source)
        return oriented.convert("RGBA")


def channel_stats(channel: Image.Image, mask: Image.Image) -> tuple[float, float]:
    histogram = channel.histogram(mask)
    count = sum(histogram)
    if not count:
        raise ValueError("L’immagine è completamente trasparente.")
    mean = sum(value * count_at_value for value, count_at_value in enumerate(histogram)) / count
    variance = sum(
        (value - mean) ** 2 * count_at_value
        for value, count_at_value in enumerate(histogram)
    ) / count
    return mean, sqrt(variance)


def match_style(source: Image.Image, reference: Image.Image, strength: float) -> Image.Image:
    if not 0 <= strength <= 1:
        raise ValueError("L’intensità deve essere compresa tra 0 e 100%.")
    if strength == 0:
        return source.copy()

    source_alpha = source.getchannel("A")
    reference_alpha = reference.getchannel("A")
    to_lab, to_rgb = lab_transforms()
    source_rgb = source.convert("RGB")
    source_lab = ImageCms.applyTransform(source_rgb, to_lab)
    reference_lab = ImageCms.applyTransform(reference.convert("RGB"), to_lab)
    adjusted = []
    for channel, target in zip(source_lab.split(), reference_lab.split()):
        mean, deviation = channel_stats(channel, source_alpha)
        target_mean, target_deviation = channel_stats(target, reference_alpha)
        # Limit gain to avoid amplifying noise in nearly uniform channels.
        gain = min(3.0, target_deviation / max(deviation, 1.0))
        table = [
            max(0, min(255, round(target_mean + (value - mean) * gain)))
            for value in range(256)
        ]
        adjusted.append(channel.point(table))

    result_lab = Image.merge("LAB", adjusted)
    styled = ImageCms.applyTransform(result_lab, to_rgb)
    result = Image.blend(source_rgb, styled, strength)
    result.putalpha(source_alpha)
    return result


def save_png(image: Image.Image, destination: Path) -> None:
    with NamedTemporaryFile(dir=destination.parent, suffix=".png", delete=False) as temporary:
        temporary_path = Path(temporary.name)
    try:
        image.save(temporary_path, format="PNG", icc_profile=SRGB.tobytes())
        temporary_path.replace(destination)
    finally:
        temporary_path.unlink(missing_ok=True)
