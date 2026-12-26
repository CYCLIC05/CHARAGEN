from dataclasses import replace

from .characters.presets import CharacterSpec


CAST = {
    "creatorize/teal-friend": CharacterSpec(
        "Teal Friend", "curl", "#fffaff", "#207a98", "#72d2c8",
        hair="#164f55", hat="#164f55", ratio=1.06, band=(1.02, 1.10),
        costume_style="tunic", face_style="painted",
        accessories=("badge",), silhouette="slim",
        body_length=1.49, leg_length=1.36,
    ),
    "creatorize/stripe-friend": CharacterSpec(
        "Stripe Friend", "knit", "#ffdbad", "#b94634", "#f4d2a3",
        hair="#4a3028", hat="#b94634", ratio=1.07, band=(1.03, 1.11),
        costume_style="knit", face_style="painted",
        accessories=("badge",), silhouette="compact",
        body_length=1.48, leg_length=1.32,
    ),
    "creatorize/sash-friend": CharacterSpec(
        "Sash Friend", "swept", "#ffd1a4", "#344d79", "#f4b23f",
        hair="#301b2a", hat="#1f3e64", ratio=1.06, band=(1.02, 1.10),
        costume_style="sash", face_style="painted",
        accessories=("sash",), silhouette="standard",
        body_length=1.50, leg_length=1.37,
    ),
    "creatorize/ember-friend": CharacterSpec(
        "Ember Friend", "scarf", "#ffd7b5", "#7a3d2e", "#e99a57",
        hair="#2d1b1d", hat="#5d2f28", ratio=1.09, band=(1.05, 1.13),
        costume_style="robe", face_style="painted",
        accessories=("beard",), silhouette="broad",
        body_length=1.53, leg_length=1.38,
    ),
    "creatorize/moss-friend": CharacterSpec(
        "Moss Friend", "plain", "#efc6a2", "#416a52", "#9cbf83",
        hair="#26372d", hat="#315742", ratio=1.04, band=(1.00, 1.08),
        costume_style="uniform", face_style="painted",
        accessories=("helmet",), silhouette="broad",
        body_length=1.55, leg_length=1.40,
    ),
    "creatorize/nova-friend": CharacterSpec(
        "Nova Friend", "brim", "#f2c7a5", "#354b72", "#a8bfd8",
        hair="#25212c", hat="#263955", ratio=1.03, band=(0.99, 1.07),
        costume_style="suit", face_style="painted",
        accessories=("glasses",), silhouette="slim",
        body_length=1.52, leg_length=1.38,
    ),
    "creatorize/kemi": CharacterSpec(
        "Kemi", "baker", "#8a5632", "#e8a13a", "#fff3d6",
        hair="#241611", hat="#fff3d6", cheek="#c46a4a",
        ratio=1.07, band=(1.03, 1.11), expression="smile", face_style="painted",
    ),
    "creatorize/tunde": CharacterSpec(
        "Tunde", "driver", "#6b3f22", "#2e6b4f", "#f2c14e",
        hair="#17100c", hat="#1f3e64", cheek="#a85a3c",
        ratio=1.05, band=(1.01, 1.09), expression="neutral", face_style="painted",
    ),
    "creatorize/sade": CharacterSpec(
        "Sade", "waiter", "#7a4a2b", "#5b3a8e", "#f5efe0",
        hair="#1d1210", hat="#f5efe0", cheek="#b96a4e",
        ratio=1.08, band=(1.04, 1.12), expression="smile", face_style="painted",
    ),
    "creatorize/bola": CharacterSpec(
        "Bola", "bowler", "#5d3a20", "#6e2f35", "#e8dcc0",
        hair="#b8bcc4", hat="#2b2320", cheek="#9c5a40",
        ratio=1.04, band=(1.00, 1.08), expression="squint", face_style="painted",
    ),
    "creatorize/funmi": CharacterSpec(
        "Funmi", "brim", "#96613a", "#c94f6d", "#ffe3a3",
        hair="#241611", hat="#e8b64c", cheek="#d98a6a",
        ratio=1.09, band=(1.05, 1.13), expression="smile", face_style="painted",
        costume_style="sash", accessories=("sash",),
    ),
    "creatorize/chidi": CharacterSpec(
        "Chidi", "flat", "#74431f", "#7a8450", "#f0e6cc",
        hair="#140d0a", hat="#4a4238", cheek="#a86444",
        ratio=1.06, band=(1.02, 1.10), expression="determined", face_style="painted",
    ),
    "creatorize/ngozi": CharacterSpec(
        "Ngozi", "scarf", "#8a5632", "#38618c", "#f4d35e",
        hair="#1d1210", hat="#38618c", cheek="#c46a4a",
        ratio=1.07, band=(1.03, 1.11), expression="smile", face_style="painted",
    ),
    "creatorize/emeka": CharacterSpec(
        "Emeka", "owner", "#6b3f22", "#33393f", "#d9c9a3",
        hair="#17100c", hat="#33393f", cheek="#a85a3c",
        ratio=1.05, band=(1.01, 1.09), expression="determined", face_style="painted",
    ),
    "creatorize/halima": CharacterSpec(
        "Halima", "guest", "#a06a42", "#8e4585", "#f7e8d0",
        hair="#241611", hat="#5b3a8e", cheek="#d98a6a",
        ratio=1.08, band=(1.04, 1.12), expression="smile", face_style="painted",
    ),
    "creatorize/yusuf": CharacterSpec(
        "Yusuf", "mayor", "#7a4a2b", "#274156", "#e8dcc0",
        hair="#2b2320", hat="#274156", cheek="#b96a4e",
        ratio=1.04, band=(1.00, 1.08), expression="squint", face_style="painted",
    ),
    "creatorize/lola": CharacterSpec(
        "Lola", "knit", "#96613a", "#e07a3f", "#fff0ca",
        hair="#241611", hat="#2e6b4f", cheek="#d98a6a",
        ratio=1.09, band=(1.05, 1.13), expression="smile", face_style="painted",
    ),
    "creatorize/segun": CharacterSpec(
        "Segun", "swept", "#5d3a20", "#b8860b", "#f5efe0",
        hair="#140d0a", hat="#b8860b", cheek="#9c5a40",
        ratio=1.06, band=(1.02, 1.10), expression="smile", face_style="painted",
    ),
}


def get_character(asset):
    return CAST.get(asset)


def character_spec(asset, name=None, skin=None, body=None):
    spec = get_character(asset)
    if spec is None:
        raise ValueError(f"Unknown authored character: {asset}")
    return replace(
        spec,
        name=name or spec.name,
        skin=skin or spec.skin,
        body=body or spec.body,
    )
