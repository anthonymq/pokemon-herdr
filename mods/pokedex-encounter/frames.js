// A working agent's Pokemon, animated frame by frame from pokemon/anim/<id>/ (see anim.js): Herdr has no
// GIF playback, so a retained nested view swaps the PNG frames. Its own timer redraws only this sprite,
// only when the frame changes, and not while the window is out of sight.
import { View, div, image } from "gpui-kit";
import { window } from "herdr";
import { FRAMES } from "./anim.js";
import { BACK_FRAMES } from "./anim-back.js";

const TICK_MS = 40;

// `back`: the Pokemon seen from behind (pokemon/anim-back/, anim-back.js), as a trainer's own in battle.
const set = (back) => (back ? { frames: BACK_FRAMES, dir: "anim-back" } : { frames: FRAMES, dir: "anim" });
export const animated = (id, back = false) => Boolean(set(back).frames[id]);

export class FrameSprite extends View {
  init(props, cx) {
    this.p = props;
    this.shown = -1;
    cx.timer.every(TICK_MS, (cx) => {
      if (window()?.visible !== false && this.index() !== this.shown) cx.notify();
    });
  }

  update(props) {
    this.p = props;
  }

  // Which frame the clock is on: every copy of a species moves in step.
  index() {
    const [n, ms] = set(this.p.back).frames[this.p.id] ?? [1, 1000];
    return Math.floor(Date.now() / ms) % n;
  }

  // The frames are cropped tight to the Pokemon, so each is drawn at its static sprite's size, feet and
  // center (anim.js): an animated Pokemon stands where, and as big as, its static self.
  render() {
    this.shown = this.index();
    const { id, size, back } = this.p;
    const { frames, dir } = set(back);
    const [, , fill, feet, center] = frames[id];
    return div().w(size).h(size).flex_none().flex().flex_col().justify_end().items_center().pb(Math.round(size * feet))
      .child(image(`mods/pokedex-agents/pokemon/${dir}/${id}/${this.shown}.png`).size(Math.round(size * fill)).flex_none()
        .relative().left(Math.round(size * center)));
  }
}
