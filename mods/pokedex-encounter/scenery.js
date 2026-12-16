// The battle's place and hour, drawn Game Boy style: gb/<place>-<time>.png and gb/pad-<place>.png, made by
// scripts/gb-scenery.py (regenerate, don't edit). The place comes from the wild Pokemon's first type, the
// hour from this machine's clock.
import { div, image } from "gpui-kit";

const DIR = "mods/pokedex-encounter/gb";
const ASPECT = 1024 / 640;
const TILE_ASPECT = 1024 / 160;
const PAD_ASPECT = 68 / 12;

const BIOME_OF_TYPE = {
  GRASS: "forest", BUG: "forest",
  WATER: "lake", ICE: "lake",
  ROCK: "cave", GROUND: "cave", FIGHTING: "cave", STEEL: "cave",
  FIRE: "volcano", DRAGON: "volcano",
  GHOST: "haunted", POISON: "haunted", PSYCHIC: "haunted",
};
export const biomeOf = (types) => BIOME_OF_TYPE[types?.[0]] ?? "meadow";

// Dawn 5-7h, day 7-17h, dusk 17-20h, night otherwise.
export function timeOfDay(date = new Date()) {
  const h = date.getHours();
  return h >= 5 && h < 7 ? "dawn" : h >= 7 && h < 17 ? "day" : h >= 17 && h < 20 ? "dusk" : "night";
}

// As wide as the stage, never stretched: cropped from the bottom when the stage is wider than the picture,
// and on a taller stage its last ground rows repeat downward. Either way the horizon (27.5% down the
// picture) stays above the wild Pokemon's pad.
export function renderScenery({ W, H, biome, time }) {
  const h = Math.round(W / ASPECT);
  const tileH = Math.max(1, Math.round(W / TILE_ASPECT));
  const tiles = Math.max(0, Math.ceil((H - h) / tileH));
  return div().absolute().left(0).top(0).w(W).h(H).overflow_hidden()
    .child(image(`${DIR}/${biome}-${time}.png`).absolute().left(0).top(0).w(W).h(h))
    .children(Array.from({ length: tiles }, (_, i) =>
      image(`${DIR}/${biome}-${time}-ground.png`).absolute().left(0).top(h + i * tileH).w(W).h(tileH)));
}

export function renderPad(biome, cx, cy, w) {
  const h = Math.round(w / PAD_ASPECT);
  return image(`${DIR}/pad-${biome}.png`).absolute().left(Math.round(cx - w / 2)).top(Math.round(cy - h / 2)).w(w).h(h);
}
