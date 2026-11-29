// Notifications for the Kanto MK-I Pokedex layout. Ordinary notifications use a sleek dark-emerald
// Pokedex card with crimson hardware trim; wild encounters open a centered battle-flash card.

import { View, div, image } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { props, closeOverlay, openOverlay, run, playSound } from "herdr";

const STRIPE = { error: "#ff4757", warning: "#ffc845", success: "#4ce68a", info: "#2cc8ff" };
const SPRITE = /^mods\/pokedex-agents\/pokemon\/\d+\.png$/;
const PIXEL = "PxPlus IBM VGA 8x16";
const ART = "mods/pokedex-console/art";
const C = {
  screenDeep: "#0e1a15",
  screen: "#14251e",
  panel: "#1c3329",
  line: "#2b4d3e",
  lcd: "#d6ecb6",
  ink: "#173026",
  cream: "#f8f2e4",
  muted: "#9bb5a5",
  crimson: "#c41e3a",
  crimsonDeep: "#4d0815",
  gold: "#ffc845",
  cyan: "#2cc8ff",
};

const isEncounter = (p) => SPRITE.test(p.icon ?? "") && /^A wild /.test(p.title ?? "");

export default class PokedexToast extends View {
  init(_props, cx) {
    const p = props() ?? {};
    if (!isEncounter(p)) return;
    if (!p.window) {
      openOverlay({
        mod: "pokedex-toast", kind: "window", key: "pokedex-wild", width: 472, height: 146,
        props: { title: p.title, body: p.body, icon: p.icon, action: p.action, timeout: p.timeout, window: true },
      });
      closeOverlay(p.overlay);
      return;
    }
    playSound("blocked");
    cx.timer.after(p.timeout ?? 15000, () => closeOverlay(props().overlay));
  }

  open(p) {
    if (p.action?.name) run(p.action.name, p.action.args ?? {});
    closeOverlay(p.overlay);
  }

  encounter(p) {
    const name = (p.title ?? "").replace(/^A wild /, "").replace(/ appeared!$/, "");
    return div().id("toast").relative().size_full().rounded(10).bg(C.screenDeep).cursor_pointer().overflow_hidden()
      .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
      .on_click(() => this.open(p))
      .child(div().absolute().top(0).left(0).size_full().rounded(10).border(4).border_color(C.gold)
        .loop("opacity", { from: 0.25, to: 1, period: 500 }))
      .child(div().absolute().top(0).left(0).size_full().rounded(10).border(2).border_color(C.crimson))
      .child(h_flex().size_full().px(16).gap(14).items_center()
        .child(div().relative().size(94).flex_none().rounded(47).bg(C.lcd).border(3).border_color(C.crimson)
          .flex().items_center().justify_center().overflow_hidden()
          .child(image(`${ART}/pokeball-watermark.svg`).absolute().size(74).opacity(0.6))
          .child(image(p.icon).size(84).loop("top", { from: 0, to: -5, period: 700 })))
        .child(v_flex().flex_1().min_w(0).gap(5)
          .child(h_flex().gap(7).items_center()
            .child(div().size(20).flex_none().rounded(4).bg(C.crimson).flex().items_center().justify_center()
              .font_family(PIXEL).text_size(15).text_color(C.cream).child("!")
              .loop("opacity", { from: 0.3, to: 1, period: 350 }))
            .child(div().font_family(PIXEL).text_size(13).text_color(C.gold).child("WILD POKEMON")))
          .child(div().truncate().font_family(PIXEL).text_size(21).line_height("23px").text_color(C.cream)
            .child(`${name.toUpperCase()} APPEARED!`))
          .child(h_flex().gap(7).items_center()
            .child(h_flex().px(8).py(3).gap(5).items_center().rounded(5).bg(C.lcd).text_color(C.ink).text_size(11.5).font_semibold()
              .child(image(`${ART}/pokeball.svg`).size(13).flex_none())
              .child("Throw Ball"))
            .child(div().flex_1().min_w(0).truncate().text_size(11).text_color(C.muted).child(p.body ?? "Waiting in the tall grass."))))
        .child(div().id("wild-close").self_start().mt(10).size(22).flex_none().flex().items_center().justify_center()
          .rounded(4).text_color(C.muted).text_size(14).hover((s) => s.bg(C.panel).text_color(C.cream))
          .on_click((_e, cx) => { cx.stop_propagation(); closeOverlay(p.overlay); })
          .child("\u00d7")));
  }

  render() {
    const p = props() ?? {};
    const stripe = STRIPE[p.level] ?? STRIPE.info;
    if (isEncounter(p)) return this.encounter(p);
    const login = /^([a-z0-9][a-z0-9_.-]{0,31}) needs login; run hc machine login \1$/.exec(p.body ?? "");
    const command = login ? `hc machine login ${login[1]}` : null;
    return h_flex()
      .id("toast")
      .size_full()
      .px(12)
      .gap(12)
      .items_center()
      .bg(C.screenDeep)
      .border_2()
      .border_color(C.crimson)
      .border_l(4)
      .rounded(8)
      .font_family("Geist")
      .cursor_pointer()
      .hover((s) => s.bg(C.screen))
      .on_click(() => this.open(p))
      .child(div().size(38).flex_none().rounded(6).bg(C.lcd).border_1().border_color(C.crimsonDeep)
        .flex().items_center().justify_center()
        .child(p.icon ? image(p.icon).size(SPRITE.test(p.icon) ? 34 : 18).flex_none() : div().size(10).rounded(5).bg(stripe)))
      .child(
        v_flex()
          .flex_1()
          .gap(2)
          .overflow_hidden()
          .child(h_flex().min_w(0).gap(6).items_center()
            .child(div().size(7).flex_none().rounded(4).bg(stripe))
            .child(div().min_w(0).truncate().font_family(PIXEL).text_size(14).line_height("16px").text_color(C.cream)
              .child((login ? `${login[1]} needs a login: run` : p.title ?? "").toUpperCase())))
          .when(!login && Boolean(p.body), (el) => el.child(div().truncate().text_size(12).text_color(C.muted).child(p.body ?? "")))
          .when(Boolean(login), (el) => el.child(h_flex().gap(8).items_center()
            .child(div().flex_1().min_w(0).truncate().tooltip(command).text_size(12).text_color(C.muted).child(command))
            .child(div().id("toast-login-copy").flex_none().px(7).py(3).rounded(4).bg(C.lcd)
              .text_size(11.5).font_semibold().text_color(C.ink).cursor_pointer().hover(s => s.bg(C.cyan))
              .on_click((_e, cx) => { cx.stop_propagation(); cx.write_to_clipboard(command); this.copied = true; cx.notify(); })
              .child(this.copied ? "Copied" : "Copy")))),
      );
  }
}
