from dataclasses import dataclass
from typing import Callable

import numpy as np

from ..core import V
from . import bank, bell, bridge, frost, house, lantern, pine, terrain, tower


@dataclass(frozen=True)
class BuildingSpec:
    id: str
    version: int
    kind: str
    footprint: tuple[float, float]
    builder: Callable


@dataclass(frozen=True)
class EnvironmentSpec:
    id: str
    version: int
    builder: Callable


def alpine_village(m, offset=0.0, snow=True):
    """Composed alpine village: contoured terrain + gorge, bridge, clock tower,
    shop/house rows, street lanterns, and pines."""
    x_axis = np.linspace(offset - 36, offset + 36, 97)
    z_axis = np.linspace(-38, 18, 81)

    def height(x, z):
        lx = x - offset
        # Deep river gorge around z = -20, framed by rising rear mountain ridges.
        gorge = -16.0 * np.exp(-(((z + 20.5) / 4.2) ** 2))
        ridge = np.maximum(0.0, (-z - 25.0) * 0.85) * (1.0 + 0.35 * np.sin(lx * 0.14))
        flanks = np.maximum(0.0, (np.abs(lx) - 24.0) * 0.45)
        plaza_flatten = np.clip((np.abs(z + 2.0) - 7.0) / 6.0, 0.0, 1.0)
        undulation = 0.25 * np.sin(lx * 0.18) * np.cos(z * 0.16) * plaza_flatten
        return gorge + ridge + flanks + undulation

    terrain(m, x_axis, z_axis, height)

    # Gorge bridge spanning X at z = -20.5
    bridge(m, V(offset, 0.0, -20.5))

    # Clock tower seated on ground (base in tower() is at o.y - 12.6)
    tower(m, V(offset + 9.5, 12.6, -11.5))

    # Left and right village house/shop rows facing the plaza
    house(m, V(offset - 9.5, 0.0, -9.0), w=8.0, h=7.0, c=0.35, shop=True)
    house(m, V(offset - 18.5, 0.0, -12.5), w=7.2, h=6.4, c=0.72, shop=False)
    house(m, V(offset + 18.5, 0.0, -10.0), w=7.8, h=6.8, c=0.58, shop=True)
    house(m, V(offset + 26.5, 0.0, -14.0), w=7.0, h=6.0, c=0.25, shop=False)

    # Street lanterns framing the plaza and tower approach
    for lx, lz in ((-4.2, -3.5), (4.2, -3.5), (-5.5, -13.0), (4.8, -13.0)):
        lantern(m, V(offset + lx, 0.36, lz))

    # Alpine pines framing the village and ridge slopes
    for px, pz, ph in (
        (-15.5, -4.5, 6.5),
        (-22.0, -6.0, 7.8),
        (15.5, -4.5, 6.8),
        (23.0, -6.5, 8.0),
        (-13.0, -27.5, 7.5),
        (-4.0, -28.0, 8.4),
        (6.0, -27.5, 7.9),
        (16.0, -28.5, 7.2),
    ):
        pine(m, V(offset + px, float(height(offset + px, pz)), pz), ph, phase=px)

    if snow:
        bank(m, V(offset - 6.0, 0.0, -6.2), (2.2, 0.45, 1.1))
        bank(m, V(offset + 5.8, 0.0, -6.4), (2.1, 0.42, 1.0))


def city_street(m, offset=0.0, snow=True):
    axis = np.linspace(offset - 14, offset + 14, 65)
    terrain(m, axis, axis, lambda x, z: 0)
    house(m, V(offset - 5.5, 0, -7), w=7.5, h=6.5, c=0.35, shop=True)
    house(m, V(offset + 5.5, 0, -7), w=7.5, h=6.5, c=0.62, shop=True)
    lantern(m, V(offset - 2.8, 0.55, -2.5))
    lantern(m, V(offset + 2.8, 0.55, -2.5))
    if snow:
        bank(m, V(offset, 0, -4.5), (2.6, 0.55, 1.0))


def park_scene(m, offset=0.0, snow=True):
    axis = np.linspace(offset - 14, offset + 14, 65)
    terrain(m, axis, axis, lambda x, z: 0)
    for x in (-7, -2.5, 3, 7.5):
        pine(m, V(offset + x, 0, -6), 5.5, phase=x)
    lantern(m, V(offset - 2.5, 0.55, -3.0))
    if snow:
        bank(m, V(offset, 0, -5), (3.2, 0.65, 1.0))


BUILDINGS: dict[str, BuildingSpec] = {
    "house": BuildingSpec("house", 1, "building", (8.0, 7.0), house),
    "shop": BuildingSpec("shop", 1, "building", (8.0, 7.0), lambda m, o, **kw: house(m, o, shop=True, **kw)),
    "tower": BuildingSpec("tower", 1, "landmark", (6.2, 6.2), tower),
    "bridge": BuildingSpec("bridge", 1, "structure", (43.0, 6.0), bridge),
    "lantern": BuildingSpec("lantern", 1, "prop", (0.5, 0.5), lantern),
    "pine": BuildingSpec("pine", 1, "foliage", (2.5, 2.5), pine),
    "bell": BuildingSpec("bell", 1, "prop", (1.5, 1.5), bell),
    "frost": BuildingSpec("frost", 1, "detail", (0.3, 0.3), frost),
    "bank": BuildingSpec("bank", 1, "terrain", (4.0, 2.0), bank),
}

ENVIRONMENTS: dict[str, EnvironmentSpec] = {
    "alpine-village": EnvironmentSpec("alpine-village", 1, alpine_village),
    "alpine": EnvironmentSpec("alpine", 1, alpine_village),
    "city-street": EnvironmentSpec("city-street", 1, city_street),
    "storefront": EnvironmentSpec("storefront", 1, city_street),
    "street": EnvironmentSpec("street", 1, city_street),
    "park": EnvironmentSpec("park", 1, park_scene),
}


def get_building(building_id: str) -> BuildingSpec:
    spec = BUILDINGS.get(building_id)
    if spec is None:
        known = ", ".join(sorted(BUILDINGS))
        raise KeyError(f"Unknown building id '{building_id}'. Registered buildings: {known}")
    return spec


def get_environment(env_id: str) -> EnvironmentSpec:
    spec = ENVIRONMENTS.get(env_id)
    if spec is None:
        known = ", ".join(sorted(ENVIRONMENTS))
        raise KeyError(f"Unknown environment id '{env_id}'. Registered environments: {known}")
    return spec


def build_environment(m, env_id: str, offset: float = 0.0, snow: bool = True):
    spec = get_environment(env_id)
    return spec.builder(m, offset=offset, snow=snow)
