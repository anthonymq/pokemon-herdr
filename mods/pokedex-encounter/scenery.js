// The battle's backdrop, in the Black/White style of the sprites: a place picked from the wild Pokemon's
// first type, under a sky that follows this machine's clock. Built in layers that never stretch out of
// shape (`image` has no fit): sky and ground are native gradients, scenery strips keep their aspect and
// tile across the width, and the sun, moon and clouds are their own elements (clouds drift natively).
import { div, image, PathBuilder, Background } from "gpui-kit";

const DIR = "mods/pokedex-encounter/scenery";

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

const SKY = {
  dawn: ["#6f86cf", "#ffd0a3"],
  day: ["#4fa3e8", "#cdeafc"],
  dusk: ["#3f3f92", "#ff9a66"],
  night: ["#0b1434", "#2a3a74"],
};
// Places with their own sky, by time.
const SKY_OF = {
  cave: { dawn: ["#17121f", "#3a2d4c"], day: ["#1a1424", "#3d3050"], dusk: ["#150f1d", "#36283f"], night: ["#0f0b16", "#2a2036"] },
  volcano: { dawn: ["#6a3a40", "#f2a070"], day: ["#8a4a3a", "#f3a874"], dusk: ["#4a2238", "#ff8048"], night: ["#1c0c12", "#5a2020"] },
  haunted: { dawn: ["#4d4a86", "#d8b7d8"], day: ["#5f5c92", "#cfc2e8"], dusk: ["#33285e", "#c87ea0"], night: ["#100a24", "#3a2b5e"] },
};
// The ground from the horizon down, and the platforms' rim / top / core.
const PLACE = {
  meadow: { ground: ["#93d26c", "#5aa843"], pad: ["#7fb85a", "#a6d77e", "#8cc466"], near: true },
  forest: { ground: ["#6aa852", "#2f6b33"], pad: ["#5c8f42", "#86b866", "#6c9f4e"], near: true },
  lake: { ground: ["#62b6e4", "#2d6fb3"], pad: ["#d8c48a", "#f0e2ad", "#e2d097"], near: true },
  cave: { ground: ["#5a4a68", "#2b2235"], pad: ["#6b5a78", "#8c7a99", "#776684"], ceiling: true },
  volcano: { ground: ["#5c3a30", "#24160f"], pad: ["#6a4438", "#8e5e4c", "#784e40"], near: true },
  haunted: { ground: ["#4f4268", "#221a34"], pad: ["#5c5078", "#7c6e9a", "#685c84"], near: true },
};
// Laid over the whole scene (not the Pokemon), so every place takes the hour's light.
const TINT = { dawn: ["#ffb07a", 0.1], day: null, dusk: ["#ff7a3c", 0.14], night: ["#0a1240", 0.32] };

export const padColors = (biome) => PLACE[biome]?.pad ?? PLACE.meadow.pad;

const RECT = () => PathBuilder.fill().move_to("0%", "0%").line_to("100%", "0%").line_to("100%", "100%").line_to("0%", "100%").close().build();
const gradient = ([top, bottom]) => window.paint_path(RECT(), Background.linear_gradient(180, top, bottom)).absolute().top(0).left(0).size_full();

// A strip `w` x `h` (its SVG's aspect) repeated across `W`, its top at `top`.
function strip(file, W, top, h, aspect, opacity = 1) {
  const w = Math.max(8, Math.round(h * aspect));
  const n = Math.ceil(W / w) + 1;
  return div().absolute().left(0).top(Math.round(top)).w(W).h(Math.round(h)).overflow_hidden().opacity(opacity)
    .flex().flex_row()
    .children(Array.from({ length: n }, () => image(`${DIR}/${file}`).w(w).h(Math.round(h)).flex_none()));
}

function cloud(id, file, aspect, w, top, from, to, period, opacity) {
  return div().id(id).absolute().top(Math.round(top)).left(Math.round(from)).w(Math.round(w)).h(Math.round(w / aspect))
    .opacity(opacity)
    .loop("left", { from: Math.round(from), to: Math.round(to), period, easing: "linear" })
    .child(image(`${DIR}/${file}`).w(Math.round(w)).h(Math.round(w / aspect)).flex_none());
}

export function renderScenery({ W, H, wide, biome, time }) {
  const place = PLACE[biome] ?? PLACE.meadow;
  const sky = SKY_OF[biome]?.[time] ?? SKY[time];
  // Above the wild Pokemon's platform (battle-anim.js puts it at 48% / 47%), so it stands on the ground.
  const horizon = Math.round(H * (wide ? 0.36 : 0.34));
  const outdoors = biome !== "cave";
  const night = time === "night";
  const farH = Math.round(Math.min(H * 0.3, W * 0.2));
  const nearH = Math.round(H * 0.11);
  const tint = TINT[time];

  return div().absolute().inset_0().size_full().overflow_hidden()
    .child(div().absolute().left(0).top(0).w(W).h(horizon + 4).child(gradient(sky)))
    .when(outdoors && night, (el) => el.child(strip("stars.svg", W, 0, horizon * 0.8, 300 / 160, 0.85)))
    // Sun or moon, high on the left (the wild Pokemon stands on the right)
    .when(outdoors && biome !== "volcano", (el) => {
      const s = Math.round(Math.min(W, H) * (night ? 0.2 : 0.26));
      const y = time === "day" || night ? H * 0.04 : horizon - s * 0.62;
      return el.child(image(`${DIR}/${night ? "moon" : "sun"}.svg`).absolute().left(Math.round(W * 0.1)).top(Math.round(y)).w(s).h(s));
    })
    .when(outdoors, (el) => el
      .child(cloud("scn-cloud-a", "cloud-a.svg", 240 / 90, W * 0.2, H * 0.07, -W * 0.25, W * 1.05, 140000, night ? 0.25 : 0.92))
      .child(cloud("scn-cloud-b", "cloud-b.svg", 3, W * 0.14, H * 0.2, W * 0.95, -W * 0.2, 180000, night ? 0.2 : 0.8))
      .child(cloud("scn-cloud-c", "cloud-b.svg", 3, W * 0.09, H * 0.13, W * 0.4, W * 0.7, 90000, night ? 0.18 : 0.7)))
    .when(Boolean(place.ceiling), (el) => el.child(strip("cave-ceiling.svg", W, 0, H * 0.2, 4)))
    .child(div().absolute().left(0).top(horizon).w(W).h(H - horizon).child(gradient(place.ground)))
    .children([0.06, 0.15, 0.27, 0.42, 0.6].map((f, i) => div().absolute().left(0)
      .top(Math.round(horizon + (H - horizon) * f)).w(W).h(Math.max(1, Math.round(1 + i * 0.8)))
      .bg(biome === "lake" ? "#ffffff" : "#000000").opacity(biome === "lake" ? 0.1 : 0.06)))
    .child(strip(`${biome}-far.svg`, W, horizon - farH * 0.86, farH, 3))
    .when(Boolean(place.near), (el) => el.child(strip(`${biome}-near.svg`, W, H - nearH, nearH, 8)))
    .when(Boolean(tint), (el) => el.child(div().absolute().inset_0().size_full().bg(tint[0]).opacity(tint[1])));
}
