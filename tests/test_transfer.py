from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

from PIL import Image

from transfer import load_image, match_style, save_png


class TransferTests(unittest.TestCase):
    def setUp(self):
        self.source = Image.new("RGBA", (2, 1))
        self.source.putdata([(200, 20, 50, 123), (0, 0, 255, 0)])
        self.reference = Image.new("RGBA", (1, 1), (20, 160, 40, 255))

    def test_zero_strength_preserves_all_pixels(self):
        self.assertEqual(match_style(self.source, self.reference, 0).tobytes(),
                         self.source.tobytes())

    def test_full_strength_changes_palette_and_preserves_alpha(self):
        result = match_style(self.source, self.reference, 1)
        self.assertEqual(result.size, self.source.size)
        self.assertEqual(result.getchannel("A").tobytes(),
                         self.source.getchannel("A").tobytes())
        for actual, expected in zip(result.getpixel((0, 0))[:3], (20, 160, 40)):
            self.assertLessEqual(abs(actual - expected), 8)

    def test_transparent_reference_is_rejected(self):
        with self.assertRaisesRegex(ValueError, "trasparente"):
            match_style(self.source, Image.new("RGBA", (1, 1)), 1)

    def test_exported_png_round_trips(self):
        with TemporaryDirectory() as directory:
            destination = Path(directory) / "risultato.png"
            result = match_style(self.source, self.reference, 0.75)
            save_png(result, destination)
            with Image.open(destination) as exported:
                self.assertEqual(exported.format, "PNG")
                self.assertTrue(exported.info["icc_profile"])
            self.assertEqual(load_image(destination).tobytes(), result.tobytes())
