"""Shared allowlisted theme catalog (no backend filesystem reads)."""

THEMES: list[dict[str, str]] = [
    {
        "id": "artisan_base",
        "displayName": "The Artisan",
        "description": "Warm earth tones, high whitespace, geometric fonts.",
        "previewColor": "#8B5A2B",
        "filename": "theme-artisan.json",
    },
    {
        "id": "christmas_eve",
        "displayName": "Christmas Eve",
        "description": "Cranberry and pine on warm snow-white, gold trim. Cozy, not garish.",
        "previewColor": "#8C1C2B",
        "filename": "theme-christmas.json",
    },
    {
        "id": "diwali_glow",
        "displayName": "Diwali Glow",
        "description": "Dark chocolate ground with diya-gold and marigold accents. Warm, low-light, celebratory.",
        "previewColor": "#C9581A",
        "filename": "theme-diwali.json",
    },
    {
        "id": "fast_casual_base",
        "displayName": "Fast Casual",
        "description": "High contrast, solid primary colors, bold typography.",
        "previewColor": "#E63946",
        "filename": "theme-fastcasual.json",
    },
    {
        "id": "festive_glow_base",
        "displayName": "Festive Glow",
        "description": "Deep Maroon background, Gold primary, elegant serif.",
        "previewColor": "#D4AF37",
        "filename": "theme-festiveglow.json",
    },
    {
        "id": "fine_dining_base",
        "displayName": "Fine Dining",
        "description": "Deep charcoal/black backgrounds, gold accents, elegant serifs.",
        "previewColor": "#D4AF37",
        "filename": "theme-finedining.json",
    },
    {
        "id": "holi_splash",
        "displayName": "Holi Splash",
        "description": "Pink, sky-blue and green powder-color splashes on cream. Loud and joyful on purpose.",
        "previewColor": "#E6357A",
        "filename": "theme-holi.json",
    },
    {
        "id": "tiranga_day",
        "displayName": "Tiranga Day",
        "description": "Saffron and green on off-white with navy accents (Ashoka Chakra blue). Clean, not flag-print gaudy.",
        "previewColor": "#FF7722",
        "filename": "theme-independence.json",
    },
    {
        "id": "midnight_toast",
        "displayName": "Midnight Toast",
        "description": "Black and gold with a violet spark. Champagne-at-midnight energy for Dec 31–Jan 1.",
        "previewColor": "#D4AF37",
        "filename": "theme-newyear.json",
    },
    {
        "id": "quirky_base",
        "displayName": "The Quirky",
        "description": "Pastel colors, heavily rounded corners, soft sans-serifs.",
        "previewColor": "#FF9CEE",
        "filename": "theme-quirky.json",
    },
    {
        "id": "winter_frost_base",
        "displayName": "Winter Frost",
        "description": "Frost White background, Deep Pine Green primary.",
        "previewColor": "#064E3B",
        "filename": "theme-winterfrost.json",
    },
]

THEMES_BY_ID: dict[str, dict[str, str]] = {t["id"]: t for t in THEMES}
THEMES_BY_FILENAME: dict[str, dict[str, str]] = {t["filename"]: t for t in THEMES}


def resolve_theme_id(theme_id: str | None = None, filename: str | None = None) -> str | None:
    """Resolve and validate a theme ID or legacy filename against the allowlist."""
    if theme_id and theme_id in THEMES_BY_ID:
        return theme_id
    if filename:
        match = THEMES_BY_FILENAME.get(filename)
        if match:
            return match["id"]
    return None
