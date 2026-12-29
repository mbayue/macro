"""Makes the dark-mode hero plate from the Sanok trucks photo: the same 8x8 Bayer dither as the light
plate, with a red-filter grade (blue sky goes dark, white trucks and cables stay lit) and the dark palette.
Run from the repo root: python3 scripts/dither-dark-hero.py (needs Pillow and numpy)."""
import numpy as np
from PIL import Image

IMG = "web/landing/public/landing/img"
PALETTE = np.array([(0, 30, 43), (8, 66, 62), (0, 104, 74), (111, 184, 146), (230, 250, 238)], dtype=np.uint8)

rgb = np.asarray(Image.open(f"{IMG}/sanok/trucks-1280.jpg").convert("RGB").resize((1280, 853)), dtype=float) / 255
tone = np.clip(1.25 * rgb[..., 0] - 0.25 * rgb[..., 2], 0, 1) ** 1.5
# The sky fades to the page colour so the headline sits on a quiet field; the deck (y > 0.42) is untouched.
y = np.linspace(0, 1, tone.shape[0])[:, None]
tone *= np.clip((y - 0.02) / 0.40, 0, 1) ** 0.8

m = np.array([[0]])
for _ in range(3):
    m = np.block([[4 * m, 4 * m + 2], [4 * m + 3, 4 * m + 1]])
threshold = np.tile((m + 0.5) / 64, (tone.shape[0] // 8 + 1, tone.shape[1] // 8 + 1))[: tone.shape[0], : tone.shape[1]]
level = np.clip(np.floor(tone * (len(PALETTE) - 1) + threshold), 0, len(PALETTE) - 1).astype(int)
Image.fromarray(PALETTE[level]).save(f"{IMG}/dither/sanok-trucks-dark.webp", lossless=True, method=6)
