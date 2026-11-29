// A Kanto MK-I Signal Beacon drawer on the work area's right edge: agents that need you (blocked)
// or finished while you weren't looking (done). Peeks as a glowing beacon; hovered, expands with
// Pokemon mascots and Jump, Peek and Pin controls.

import { View, div, svg, image } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { agents, focused, layout, nextCommand, notify, placement, run, shared, theme } from "herdr";

const C = {
  screenDeep: "#0e1a15",
  screen: "#14251e",
  panel: "#1c3329",
  raised: "#264437",
  line: "#2b4d3e",
  crimson: "#c41e3a",
  crimsonDeep: "#4d0815",
  lcd: "#d6ecb6",
  ink: "#173026",
  cream: "#f8f2e4",
  muted: "#9bb5a5",
  cyan: "#2cc8ff",
  ledRed: "#ff4757",
  ledAmber: "#ffc845",
  ledGreen: "#4ce68a",
  key: "#252a30",
  keyHi: "#3b424b",
  keyEdge: "#14171b",
};
const PIXEL = "PxPlus IBM VGA 8x16";
const RANK = { blocked: 0, done: 1 };

function needy() {
  return agents().filter(a => a.status in RANK)
    .sort((a, b) => RANK[a.status] - RANK[b.status] || b.seq - a.seq);
}

function findNode(node, id) {
  if (!node) return null;
  if (node.id === id) return node;
  for (const c of node.children ?? []) {
    const hit = findNode(c, id);
    if (hit) return hit;
  }
  return null;
}

function mascotOf(spaceName) {
  if (!spaceName) return null;
  const key = (shared("pokedex.projects") ?? {})[spaceName] ?? spaceName;
  const id = (shared("pokedex.partners") ?? {})[(shared("pokedex.keys") ?? {})[key] ?? key];
  return Number.isInteger(id) && id >= 1 && id <= 151 ? id : null;
}

export default class PokedexAlerts extends View {
  init(_props, cx) {
    cx.spawn(async (cx) => {
      for (;;) {
        const c = await nextCommand();
        this.command(c);
        cx.notify();
      }
    });
  }

  command(c) {
    const first = needy()[0];
    if (c === "next-needy" || c === "peek") {
      if (!first) return notify({ title: "No agent needs you", level: "info", timeout: 2000 });
      run(c === "peek" ? "terminal.peek" : "agent.focus", { terminal: first.address });
      if (c === "next-needy") run("pane.focus", { terminal: first.address });
    } else if (c === "pin") {
      const me = agents().find(a => a.address === focused()?.terminal);
      if (!me) return notify({ title: "Focus an agent to pin it", level: "info", timeout: 2000 });
      run("terminal.pin", { terminal: me.address, pinned: !me.pinned });
    } else if (c === "focus") {
      const view = findNode(layout()?.root ?? layout(), "view");
      run("layout.select", { stack: "view", child: view?.active === "focus" ? "main" : "focus" });
    }
  }

  icon(p) {
    if (!p?.icon) return null;
    return p.tint ? svg(p.icon).size(13).flex_none().text_color(C.cream) : image(p.icon).size(13).flex_none();
  }

  button(id, label, onClick, primary = false) {
    return div().id(id).px(8).h(22).flex().items_center().flex_none().rounded(4)
      .border_1().border_color(primary ? C.lcd : C.keyEdge)
      .bg(primary ? C.lcd : C.key).text_size(11).font_semibold()
      .text_color(primary ? C.ink : C.cream).cursor_pointer()
      .hover(s => s.bg(primary ? C.cyan : C.keyHi).border_color(C.cyan).text_color(primary ? C.ink : "#ffffff"))
      .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
      .on_click((_e, cx) => { cx.stop_propagation(); onClick(); })
      .child(label);
  }

  row(a, right) {
    const blocked = a.status === "blocked";
    const color = blocked ? C.ledAmber : C.ledGreen;
    const dot = div().size(11).flex_none().rounded(6).bg(C.screenDeep).p(1.5).border_1().border_color(color + "88")
      .child(div().size_full().rounded(5).bg(blocked ? C.ledRed : C.ledGreen)
        .when(blocked, el => el.loop("opacity", { from: 0.35, to: 1, period: 800 })));
    const pic = this.icon(a.program);
    const pet = mascotOf(a.space_name);
    const body = v_flex().flex_1().min_w(0).gap(3)
      .child(h_flex().gap(6).items_center()
        .when(Boolean(pet), el => el.child(div().size(20).flex_none().rounded(4).bg(C.panel).overflow_hidden().flex().items_center().justify_center()
          .child(image(`mods/pokedex-agents/pokemon/${pet}.png`).size(24).flex_none())))
        .when(Boolean(pic), el => el.child(pic))
        .child(div().truncate().font_family(PIXEL).text_size(14).text_color(C.cream)
          .child((a.program?.name ?? a.app ?? "agent").toUpperCase())))
      .child(div().truncate().text_size(11).text_color(color)
        .child(`${blocked ? "Needs you" : "Done"} \u00b7 ${a.space_name} / ${a.tab_name}`))
      .child(h_flex().gap(5).pt(2)
        .child(this.button(`al-j-${a.address}`, "Jump", () => {
          run("agent.focus", { terminal: a.address });
          run("pane.focus", { terminal: a.address });
        }, true))
        .child(this.button(`al-p-${a.address}`, "Peek", () => run("terminal.peek", { terminal: a.address })))
        .child(this.button(`al-n-${a.address}`, a.pinned ? "Unpin" : "Pin",
          () => run("terminal.pin", { terminal: a.address, pinned: !a.pinned }))));
    const lead = div().w(30).flex_none().flex().justify_center().pt(5).child(dot);
    return h_flex().id(`al-${a.address}`).w(288).px(6).py(9).gap(6).items_start()
      .bg(C.screen).border_b(1).border_color(C.line)
      .children(right ? [body, lead] : [lead, body]);
  }

  render() {
    const list = needy();
    const right = (placement()?.edge ?? "right") === "right";
    if (!list.length) {
      return v_flex().id("pokedex-alerts").w(32).h(34).items_center().justify_center().gap(3)
        .bg(C.screenDeep).rounded(5).border_l(2.5).border_color(C.crimson)
        .tooltip("Pokedex Signal Beacon \u00b7 All agents clear")
        .child(div().size(9).rounded(5).bg("#142b21").p(1.5).border_1().border_color(C.ledGreen + "55")
          .child(div().size_full().rounded(4).bg(C.ledGreen).opacity(0.85)))
        .child(div().w(12).h(1.5).rounded(1).bg(C.line));
    }
    const hasBlocked = list.some(a => a.status === "blocked");
    const headCount = div().w(30).flex_none().flex().justify_center()
      .child(div().px(5).py(1).rounded(4).bg(C.screenDeep).border_1().border_color(hasBlocked ? C.ledAmber : C.ledGreen)
        .font_family(PIXEL).text_size(13).line_height("13px").text_color(hasBlocked ? C.ledAmber : C.ledGreen).child(`${list.length}`));
    const headTitle = div().flex_1().font_family(PIXEL).text_size(14).text_color(C.cream).child(hasBlocked ? "SIGNAL ALERT" : "COMPLETED");
    return v_flex().id("pokedex-alerts").w(288).max_h(520).overflow_y_scrollbar().bg(C.screenDeep).font_family("Geist")
      .child(h_flex().w(288).px(6).h(30).gap(6).items_center().bg(C.crimson).border_b(2).border_color(C.crimsonDeep)
        .children(right ? [headTitle, headCount] : [headCount, headTitle]))
      .children(list.map(a => this.row(a, right)));
  }
}
