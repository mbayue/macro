"""Makes the dark-mode plates from two Sanok photos: the hero's trucks and the closing section's workers.
Same 8x8 Bayer dither as the light plates, with a red-filter grade (blue sky goes dark, white trucks and
cables stay lit) and the dark palette.
Run from the repo root: python3 scripts/dither-dark-plates.py (needs Pillow and numpy)."""
import numpy as np
from PIL import Image

IMG = "web/landing/public/landing/img"
PALETTE = np.array([(0, 30, 43), (8, 66, 62), (0, 104, 74), (111, 184, 146), (230, 250, 238)], dtype=np.uint8)

m = np.array([[0]])
for _ in range(3):
    m = np.block([[4 * m, 4 * m + 2], [4 * m + 3, 4 * m + 1]])


def make_plate(name, gamma, sky_fade):
    rgb = np.asarray(Image.open(f"{IMG}/sanok/{name}-1280.jpg").convert("RGB").resize((1280, 853)), dtype=float) / 255
    tone = np.clip(1.25 * rgb[..., 0] - 0.25 * rgb[..., 2], 0, 1) ** gamma
    if sky_fade:
        # The sky fades to the page colour so the headline sits on a quiet field; the deck (y > 0.42) is untouched.
        y = np.linspace(0, 1, tone.shape[0])[:, None]
        tone *= np.clip((y - 0.02) / 0.40, 0, 1) ** 0.8
    threshold = np.tile((m + 0.5) / 64, (tone.shape[0] // 8 + 1, tone.shape[1] // 8 + 1))[: tone.shape[0], : tone.shape[1]]
    level = np.clip(np.floor(tone * (len(PALETTE) - 1) + threshold), 0, len(PALETTE) - 1).astype(int)
    Image.fromarray(PALETTE[level]).save(f"{IMG}/dither/sanok-{name}-dark.webp", lossless=True, method=6)


make_plate("trucks", gamma=1.5, sky_fade=True)
# The clouds would glare at full strength behind the closing text, so this plate is graded darker.
make_plate("workers", gamma=2.2, sky_fade=False)
