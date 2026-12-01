import { View, div, image, svg } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { shared, props, closeOverlay, settings, run } from "herdr";
import { game, throwRate, nameOf, partyOf, projectLabel, CAUGHT, ITEMS, BALLS, ENCOUNTER_MS, WILD_MAX } from "./game.js";
import { call } from "./server.js";

// Silph OS + Gen 1 Handheld Battle Arena palette
const C = {
  crimson: "#c41e3a",
  crimsonDark: "#7a0e22",
  crimsonDeep: "#4d0815",
  crimsonHi: "#e8475f",
  key: "#252a30",
  keyHi: "#3b424b",
  keyEdge: "#14171b",
  surface: "#0c1713",
  header: "#13231d",
  screenDeep: "#0e1a15",
  screen: "#13221c",
  panel: "#192e25",
  raised: "#234033",
  line: "#2b4d3e",
  lineSoft: "#1e362c",
  frame: "#356352",
  lcd: "#d6ecb6",
  lcdHi: "#eaf7d5",
  lcdMid: "#c7e0a3",
  lcdShade: "#b2cf8c",
  ink: "#173026",
  inkSoft: "#315244",
  cream: "#f8f2e4",
  cyan: "#2cc8ff",
  muted: "#96b0a0",
  dim: "#658072",
  gold: "#f0c75e",
  ledRed: "#ff4757",
  ledAmber: "#ffc845",
  ledGreen: "#4ce68a",
};
const PIXEL = "PxPlus IBM VGA 8x16";
const ART = "mods/pokedex-console/art";

const SAY = {
  caught: (n) => `Gotcha! ${n} was caught! Added to your Kanto Pokedex.`,
  missed: (n, left) => `Oh no! ${n} broke free!${Number.isInteger(left) ? ` (${left} throw${left === 1 ? "" : "s"} left)` : ""}`,
  fled: (n) => `${n} fled into the tall grass!`,
  left: (n) => `You safely left ${n} in the tall grass.`,
  gone: () => "The wild Pokemon is gone.",
  empty: () => "No balls of that kind left.",
};
const BALL = {
  poke: { name: "Poke Ball", key: "1", icon: `${ART}/pokeball.svg`, accent: C.crimsonHi },
  great: { name: ITEMS.great.name, key: "2", icon: `${ART}/greatball.svg`, accent: C.cyan },
  ultra: { name: ITEMS.ultra.name, key: "3", icon: `${ART}/ultraball.svg`, accent: C.gold },
};
const same = (a, b) => a && b && a.id === b.id && a.at === b.at;

function timeLeft(at) {
  const ms = Math.max(0, ENCOUNTER_MS - (Date.now() - at));
  const h = Math.floor(ms / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  return h > 0 ? `${h}h ${m}m LEFT` : `${m}m LEFT`;
}

export default class PokedexEncounter extends View {
  init(_props, cx) {
    this.handle = cx.focus_handle();
    if (!props()?.embedded) this.handle.focus();
    this.width = 1040;
    this.lastReqSeq = 0;
    this.pick = null;
    this.result = null;
    this.last = null;
    this.error = null;
    this.busy = false;
  }

  closeScreen() {
    const overlay = props()?.overlay;
    if (overlay) closeOverlay(overlay);
    else run("layout.select", { stack: "screen", child: "work-body" });
  }

  queue() {
    return game().wild.filter((e) => e.staying || Date.now() - e.at <= ENCOUNTER_MS);
  }

  radarBadge() {
    return div().size(28).flex_none().rounded(6).bg(C.surface).border_1().border_color(C.line)
      .flex().items_center().justify_center()
      .child(image(`${ART}/pokeball.svg`).size(17).flex_none());
  }

  section(label, right = null) {
    return h_flex().flex_none().gap(6).items_center()
      .child(div().size(5).rounded(3).bg(C.cyan).flex_none())
      .child(div().flex_none().font_family(PIXEL).text_size(12).text_color(C.lcd).child(label))
      .child(div().flex_1().h(1).bg(C.lineSoft))
      .when(Boolean(right), el => el.child(right));
  }

  // Always renders all 5 tall-grass radar slots in a single horizontal row
  radarSlots(list, e, ended) {
    return h_flex().w_full().gap(6).items_center()
      .children([0, 1, 2, 3, 4].map((i) => {
        const w = list[i];
        if (!w) {
          return div().id(`wild-empty-${i}`).flex_1().h(54).rounded(6)
            .bg(C.screen).border_1().border_color(C.lineSoft)
            .flex().items_center().justify_center()
            .child(div().size(5).rounded(3).bg(C.lineSoft));
        }
        const active = !ended && same(w, e);
        return div().id(`wild-${i}`).relative().flex_1().h(54).rounded(6)
          .bg(active ? C.raised : C.panel)
          .border(active ? 1.5 : 1).border_color(active ? C.cyan : C.line)
          .when(!active, el => el.opacity(0.75))
          .flex().items_center().justify_center().cursor_pointer()
          .hover(el => el.bg(C.raised).border_color(C.cyan).opacity(1))
          .tooltip(`${nameOf(w.id)}${w.weak ? ` \u00b7 weakened \u00d7${w.weak}` : ""}`)
          .on_click((_ev, cx) => {
            this.pick = { id: w.id, at: w.at };
            this.result = null;
            this.error = null;
            cx.notify();
          })
          .child(image(`mods/pokedex-agents/pokemon/${w.id}.png`).size(42))
          .when(Boolean(w.weak), el => el.child(div().absolute().top(3).right(3).size(6).rounded(3).bg(C.gold)));
      }));
  }

  ballCartridge(id, ballKey, count, rateFrac, onClick, primary, disabled = false) {
    const meta = BALL[ballKey];
    const pct = Math.max(0, Math.min(100, Math.round(rateFrac * 100)));
    if (disabled) {
      return v_flex().id(id).w_full().p(9).gap(6).rounded(7)
        .bg(C.screen).border_1().border_color(C.lineSoft).opacity(0.45)
        .child(h_flex().gap(9).items_center()
          .child(div().size(34).flex_none().rounded(6).bg(C.surface).border_1().border_color(C.lineSoft)
            .flex().items_center().justify_center()
            .child(image(meta.icon).size(20).flex_none()))
          .child(v_flex().flex_1().min_w(0).gap(2)
            .child(h_flex().gap(5).items_center()
              .child(div().font_family(PIXEL).text_size(13).text_color(C.muted).child(meta.name.toUpperCase()))
              .child(div().px(4).py(0.5).rounded(3).bg(C.surface).font_family(PIXEL).text_size(9.5).text_color(C.dim).child(`[${meta.key}]`)))
            .child(div().text_size(10.5).text_color(C.dim).child("Out of stock (\u00d70)")))
          .child(div().font_family(PIXEL).text_size(14).text_color(C.dim).child(`${pct}%`)))
        .child(div().h(4).w_full().rounded(2).bg(C.surface));
    }

    return v_flex().id(id).w_full().p(9).gap(6).rounded(7)
      .bg(primary ? C.lcd : C.panel)
      .border_1().border_color(primary ? C.lcd : meta.accent + "77").border_b(2)
      .cursor_pointer()
      .hover(el => el.bg(primary ? C.lcdHi : C.raised).border_color(C.cyan))
      .on_click(onClick)
      .child(h_flex().gap(9).items_center()
        .child(div().size(34).flex_none().rounded(6)
          .bg(primary ? C.ink + "16" : C.screenDeep)
          .border_1().border_color(primary ? C.ink + "2a" : C.line)
          .flex().items_center().justify_center()
          .child(image(meta.icon).size(22).flex_none()))
        .child(v_flex().flex_1().min_w(0).gap(2)
          .child(h_flex().gap(5).items_center()
            .child(div().font_family(PIXEL).text_size(13.5).line_height("14px")
              .text_color(primary ? C.ink : C.cream).child(meta.name.toUpperCase()))
            .child(div().px(4).py(0.5).rounded(3)
              .bg(primary ? C.ink + "1f" : C.screenDeep)
              .font_family(PIXEL).text_size(9.5)
              .text_color(primary ? C.ink : C.muted).child(`[${meta.key}]`)))
          .child(h_flex().gap(6).items_center()
            .child(div().text_size(10.5).font_semibold().text_color(primary ? C.inkSoft : C.muted)
              .child(ballKey === "poke" ? "Encounter stock" : "From item bag"))
            .child(div().px(4).py(0.5).rounded(3).bg(primary ? C.ink + "18" : C.screenDeep)
              .font_family(PIXEL).text_size(10).text_color(primary ? C.ink : C.cream).child(`\u00d7${count}`))))
        .child(div().px(7).py(3).rounded(4).bg(primary ? C.ink : C.screenDeep)
          .border_1().border_color(primary ? C.ink : meta.accent + "66")
          .font_family(PIXEL).text_size(13.5).line_height("14px")
          .text_color(primary ? C.lcd : meta.accent).child(`${pct}%`)))
      .child(div().h(4).w_full().flex().items_center().rounded(2)
        .bg(primary ? C.ink + "24" : C.screenDeep).overflow_hidden()
        .child(div().h(4).rounded(2).bg(primary ? C.ink : meta.accent).w(`${Math.max(4, pct)}%`)));
  }

  actionButton(id, label, onClick, primary = true) {
    return div().id(id).w_full().h(34).flex().items_center().justify_center().rounded(6)
      .bg(primary ? C.lcd : C.panel).border_1().border_color(primary ? C.lcd : C.line).border_b(2)
      .font_family(PIXEL).text_size(13).text_color(primary ? C.ink : C.cream).cursor_pointer()
      .hover(el => el.bg(primary ? C.cyan : C.raised).border_color(C.cyan).text_color(primary ? C.ink : C.cream))
      .on_click(onClick).child(label);
  }

  statTile(label, value, accent) {
    return v_flex().flex_1().min_w(0).overflow_hidden().rounded(5).bg(C.screen).border_1().border_color(C.line)
      .child(div().h(2).w_full().bg(accent))
      .child(v_flex().px(8).py(5).gap(1)
        .child(div().text_size(8.5).font_semibold().text_color(C.muted).child(label))
        .child(div().font_family(PIXEL).text_size(14).line_height("14px").text_color(C.cream).child(String(value))));
  }

  // Left/Main Gen 1 Handheld Backlit Sage-LCD Battle Arena
  battleArena(shown, e, ended, name, caught, party, shiny, statusText, wide) {
    if (!shown) {
      return v_flex().flex_1().h_full().min_w(0).min_h(0).p(wide ? 14 : 10)
        .bg(C.screenDeep).when(wide, el => el.border_r(1).border_color(C.lineSoft))
        .child(v_flex().flex_1().w_full().items_center().justify_center().gap(10).p(20)
          .rounded(8).bg(C.screen).border(1.5).border_color(C.line)
          .child(div().size(72).rounded(36).bg(C.panel).border_1().border_color(C.line).flex().items_center().justify_center()
            .child(image(`${ART}/pokeball.svg`).size(38).opacity(0.75)))
          .child(div().font_family(PIXEL).text_size(20).text_color(C.cream).child("NO WILD SIGNALS DETECTED"))
          .child(div().text_size(12).text_color(C.muted).child("Finished agent tasks have a 15% chance to draw a wild Pokemon into the tall grass for 24h.")));
    }

    const isCaught = caught.includes(shown.id);
    const isLegendary = Boolean(shown.staying);
    const lead = party[0] ?? null;
    const leadShiny = lead ? shiny.includes(lead.id) : false;
    const weakCount = e?.weak ?? 0;
    const ballsLeft = e?.balls ?? 0;
    const baseOdds = e ? Math.round(throwRate(e, "poke") * 100) : 0;
    const spriteSize = wide ? 168 : 96;

    return v_flex().flex_1().h_full().min_w(0).min_h(0).p(wide ? 14 : 10)
      .bg(C.screenDeep).when(wide, el => el.border_r(1).border_color(C.lineSoft))
      .child(v_flex().flex_1().w_full().min_h(0).rounded(8).overflow_hidden()
        .bg(C.lcd).border(2).border_color(C.line).shadow_sm()
        // Upper Battle Field (Gen 1 Opposing Diagonal)
        .child(v_flex().flex_1().min_h(0).p(wide ? 16 : 10).justify_between()
          // Row 1: Top-Left Enemy Status Bracket + Top-Right Wild Pokemon Stage
          .child(h_flex().w_full().items_start().justify_between().gap(12)
            // Gen 1 Enemy Status Bracket
            .child(v_flex().min_w(wide ? 260 : 180).max_w(340).px(10).py(8).gap(5)
              .bg(C.lcdMid).border_l(3).border_b(3).border_color(C.ink).rounded_bl(4)
              .child(h_flex().gap(6).items_center().justify_between()
                .child(h_flex().gap(6).items_center().min_w(0)
                  .child(div().truncate().font_family(PIXEL).text_size(wide ? 20 : 16).line_height("20px")
                    .text_color(C.ink).child(`WILD ${name.toUpperCase()}`))
                  .when(!isCaught, el => el.child(div().flex_none().px(5).py(1).rounded(3).bg(C.crimson)
                    .font_family(PIXEL).text_size(10).line_height("10px").text_color(C.cream).child("NEW!")))
                  .when(isCaught, el => el.child(image(`${ART}/pokeball.svg`).size(13).flex_none())))
                .child(h_flex().gap(4).items_center().flex_none()
                  .when(isLegendary, el => el.child(div().px(5).py(1).rounded(3).bg(C.ink)
                    .font_family(PIXEL).text_size(9.5).text_color(C.gold).child("LEGENDARY")))
                  .child(div().px(5).py(1).rounded(3).bg(C.ink)
                    .font_family(PIXEL).text_size(11).text_color(C.lcd).child(`#${String(shown.id).padStart(3, "0")}`))))
              // HP-style Catch Readiness / Weakening Bar
              .child(h_flex().gap(7).items_center()
                .child(div().font_family(PIXEL).text_size(10.5).text_color(C.ink).child("CATCH"))
                .child(h_flex().flex_1().h(10).p(1.5).gap(2).items_center().rounded(3)
                  .bg(C.ink)
                  .children([1, 2, 3].map(n => div().flex_1().h_full().rounded(1.5)
                    .bg(weakCount >= n ? C.crimsonHi : C.inkSoft))))
                .child(div().flex_none().font_family(PIXEL).text_size(11).text_color(C.ink)
                  .child(e ? `${baseOdds}%` : "---")))
              .child(h_flex().items_center().justify_between().text_size(10).font_semibold().text_color(C.inkSoft)
                .child(div().child(weakCount > 0 ? `WEAKENED \u00d7${weakCount} (+${weakCount * 25}% ODDS)` : "FINISH AGENT TASKS TO WEAKEN"))
                .when(isCaught, el => el.child(div().child("REGISTERED")))))
            // Upper-Right Wild Pokemon Turf Stage
            .child(div().relative().w(wide ? 260 : 130).h(wide ? 190 : 106).flex_none()
              .flex().items_center().justify_center().overflow_hidden()
              .child(image(`${ART}/pokeball-watermark.svg`).absolute().size(wide ? 156 : 86).opacity(0.9))
              .child(div().absolute().bottom(wide ? 12 : 6).w(wide ? 206 : 112).h(wide ? 32 : 18)
                .rounded(16).bg(C.lcdShade).border_1().border_color(C.ink + "33"))
              .child(image(`mods/pokedex-agents/pokemon/${shown.id}.png`).size(spriteSize).mb(wide ? 14 : 6)
                .when(this.result === "caught" && Boolean(ended), el => el.opacity(0.18))
                .when(!ended, el => el.loop("top", { from: 0, to: -6, period: 900 })))
              .when(this.result === "caught" && Boolean(ended), el => el.child(
                image(`${ART}/pokeball.svg`).size(42).flex_none()))))
          // Row 2: Bottom-Left Player Party Lead Facing Off + Throw Pips
          .child(h_flex().w_full().items_end().justify_between().gap(10)
            .child(h_flex().gap(10).items_end()
              .when(Boolean(lead), el => el.child(div().relative().size(wide ? 68 : 44).flex_none()
                .rounded(8).bg(C.lcdMid).border(1.5).border_color(C.ink + "66")
                .overflow_hidden().flex().items_center().justify_center()
                .child(image(`${ART}/pokeball-watermark.svg`).absolute().size(wide ? 52 : 44).opacity(0.7))
                .child(image(`mods/pokedex-agents/pokemon/${leadShiny ? "shiny/" : ""}${lead.id}.png`).size(wide ? 62 : 40).flex_none())))
              .child(v_flex().px(10).py(6).gap(3)
                .bg(C.lcdMid).border_r(3).border_b(3).border_color(C.ink).rounded_br(4)
                .child(h_flex().gap(6).items_center()
                  .child(div().font_family(PIXEL).text_size(12).text_color(C.ink)
                    .child(lead ? `LEAD \u00b7 ${nameOf(lead.id).toUpperCase()}` : "TRAINER READY"))
                  .when(Boolean(lead), el => el.child(div().px(4).py(0.5).rounded(2).bg(C.ink)
                    .font_family(PIXEL).text_size(10).text_color(C.lcd).child(`LV${lead.level}`))))
                .child(h_flex().gap(6).items_center()
                  .child(div().font_family(PIXEL).text_size(10).text_color(C.inkSoft).child("THROWS"))
                  .child(h_flex().gap(4).items_center()
                    .children(Array.from({ length: BALLS }, (_, n) => div().size(11).rounded(6)
                      .bg(n < ballsLeft ? C.crimson : C.lcdShade)
                      .border_1().border_color(C.ink + "66")))))))
            .child(div().flex_1())))
        // Classic Game Boy Double-Bordered Battle Dialogue Box
        .child(div().flex_none().mx(10).mb(10).p(3).rounded(6).bg(C.ink)
          .child(h_flex().h(wide ? 56 : 48).px(14).gap(10).items_center().rounded(4)
            .bg(C.lcdHi).border_1().border_color(C.ink)
            .child(div().flex_1().min_w(0).font_family(PIXEL).text_size(wide ? 14.5 : 12.5).line_height("18px")
              .text_color(this.error || this.result === "fled" ? C.crimsonDark : C.ink)
              .child(statusText))
            .when(this.busy, el => el.child(svg("mods/workspace-chrome/spinner.svg").size(16).flex_none().text_color(C.ink).spin(900))))));
  }

  render(cx) {
    const overlay = props()?.overlay;
    const embedded = Boolean(props()?.embedded);
    if (embedded) {
      const req = shared("pokedex.encounter.req");
      if (req?.seq && req.seq !== this.lastReqSeq) {
        this.lastReqSeq = req.seq;
        this.result = null;
        this.last = null;
        this.error = null;
        cx.spawn(async () => { this.handle.focus(); });
      }
    }

    const close = () => this.closeScreen();
    const g = game();
    const caught = shared(CAUGHT) ?? [];
    const party = partyOf(g);
    const shiny = g.shiny ?? [];
    const list = this.queue();
    const e = list.find((w) => same(w, this.pick)) ?? list[0] ?? null;
    const index = e ? list.findIndex((w) => same(w, e)) : -1;
    const ended = this.result && !["missed", "empty"].includes(this.result) && this.last;
    const shown = ended ? this.last : e;
    const name = shown ? nameOf(shown.id) : "";
    const bag = g.bag ?? {};
    const left = { poke: e?.balls ?? 0, great: bag.great ?? 0, ultra: bag.ultra ?? 0 };
    const rate = (ball) => e ? throwRate(e, ball) : 0;

    const triggerAct = (eventCx, action, ...args) => {
      if (this.busy || index < 0) return;
      this.busy = true;
      this.last = e;
      this.pick = null;
      this.error = null;
      eventCx.notify();
      eventCx.spawn(async (cx) => {
        try {
          const r = await call(action, ...args, index);
          this.result = action === "runAway" ? "left" : r;
          if (r === "missed" || r === "empty") this.pick = { id: e.id, at: e.at };
        } catch (error) { this.error = error.message; }
        this.busy = false;
        cx.notify();
      });
    };
    const act = (action, ...args) => (_ev, eventCx) => triggerAct(eventCx, action, ...args);

    const statusText = this.error ? this.error
      : this.result === "missed" ? SAY.missed(name, e?.balls)
      : this.result ? SAY[this.result](name)
      : e ? `A wild ${name} appeared! Throw a Poke Ball to catch it.`
      : "No wild Pokemon in the tall grass right now.";

    const wide = this.width >= 780;
    const enc = g.encounters ?? { seen: 0, caught: 0, fled: 0 };

    const commandDeck = () => v_flex().when(wide, el => el.w(336).flex_none().h_full())
      .when(!wide, el => el.w_full().flex_none())
      .p(14).gap(12).bg(C.surface).overflow_y_scrollbar()
      .child(this.section(`TALL GRASS RADAR  ${list.length}/${WILD_MAX}`))
      .child(this.radarSlots(list, e, ended))
      .child(this.section(e && !ended ? "BALL BELT / THROW" : "ENCOUNTER STATUS"))
      .when(Boolean(e) && !ended, el => el.child(v_flex().gap(7)
        .children(["poke", "great", "ultra"].map((ball) => this.ballCartridge(
          `enc-${ball}`, ball, left[ball], rate(ball), act("throwBall", ball), ball === "poke", left[ball] < 1)))
        .child(this.actionButton("enc-run", "RUN AWAY  [R]", act("runAway"), false))))
      .when(Boolean(ended) && Boolean(e), el => el.child(v_flex().gap(7)
        .child(this.actionButton("enc-next", `NEXT: ${nameOf(e.id).toUpperCase()}  [ENTER]`,
          (_ev, cx) => { this.result = null; this.last = null; this.error = null; cx.notify(); }, true))
        .child(this.actionButton("enc-close", embedded ? "RETURN TO TERMINALS  [ESC]" : "CLOSE  [ESC]", close, false))))
      .when(!e, el => el.child(this.actionButton("enc-close", embedded ? "RETURN TO TERMINALS  [ESC]" : "CLOSE  [ESC]", close, true)))
      .child(this.section("FIELD TELEMETRY"))
      .child(h_flex().gap(6)
        .child(this.statTile("SEEN", enc.seen ?? 0, C.cyan))
        .child(this.statTile("CAUGHT", enc.caught ?? 0, C.ledGreen))
        .child(this.statTile("FLED", enc.fled ?? 0, C.ledRed)))
      .when(Boolean(shown), el => el.child(v_flex().p(9).gap(4).rounded(6).bg(C.screen).border_1().border_color(C.line)
        .child(h_flex().items_center().justify_between()
          .child(div().font_family(PIXEL).text_size(11).text_color(C.lcd)
            .child(shown.staying ? "STAYS \u00b7 LEGENDARY" : timeLeft(shown.at)))
          .when(Boolean(shown.project), el => el.child(div().truncate().max_w(160).text_size(10.5).font_semibold().text_color(C.muted)
            .child(`@ ${projectLabel(shown.project)}`))))
        .child(div().text_size(10.5).text_color(C.muted)
          .child(e ? "Keys: [1] Poke  [2] Great  [3] Ultra  [R] Run  [Esc] Back" : "Press [Enter] for next signal or [Esc] to return."))));

    return v_flex().id("pokedex-encounter").size_full().min_w(0).min_h(0).overflow_hidden()
      .bg(C.surface)
      .when(!embedded, el => el.border(1.5).border_color(C.frame).rounded(10).shadow_lg())
      .text_color(C.cream).font_family("Geist")
      .track_focus(this.handle)
      .on_mouse_down("left", () => this.handle.focus())
      .on_size_change((size, eventCx) => {
        this.width = size.width / (Number(settings().zoom) || 1);
        eventCx.notify();
      })
      .on_key_down((ev, eventCx) => {
        if (ev.keystroke === "escape" && embedded) {
          close();
          eventCx.stop_propagation();
          return;
        }
        if (ev.keystroke === "1" && e && !ended && left.poke > 0) { triggerAct(eventCx, "throwBall", "poke"); eventCx.stop_propagation(); return; }
        if (ev.keystroke === "2" && e && !ended && left.great > 0) { triggerAct(eventCx, "throwBall", "great"); eventCx.stop_propagation(); return; }
        if (ev.keystroke === "3" && e && !ended && left.ultra > 0) { triggerAct(eventCx, "throwBall", "ultra"); eventCx.stop_propagation(); return; }
        if (ev.keystroke === "r" && e && !ended) { triggerAct(eventCx, "runAway"); eventCx.stop_propagation(); return; }
        if (ev.keystroke === "enter") {
          if (ended && e) { this.result = null; this.last = null; this.error = null; eventCx.notify(); eventCx.stop_propagation(); }
          else if (!e) { close(); eventCx.stop_propagation(); }
        }
      })
      // Native Silph OS Battle Visor Header
      .child(v_flex().flex_none().bg(C.header).border_b(1).border_color(C.lineSoft)
        .child(div().h(2).w_full().bg(list.length ? C.gold : C.cyan))
        .child(h_flex().h(44).px(14).gap(10).items_center()
          .child(this.radarBadge())
          .child(v_flex().flex_1().min_w(0).gap(1)
            .child(div().truncate().font_family(PIXEL).text_size(19).line_height("19px").text_color(C.cream).child("WILD ENCOUNTER"))
            .child(div().text_size(9.5).font_semibold().text_color(C.muted).child("SILPH OS / TALL GRASS RADAR \u00b7 KANTO SECTOR")))
          .child(h_flex().flex_none().h(26).px(9).gap(6).items_center().rounded(5).bg(C.surface).border_1().border_color(C.line)
            .child(div().size(6).rounded(3).bg(list.length ? C.ledAmber : C.dim).flex_none())
            .child(div().font_family(PIXEL).text_size(12).text_color(list.length ? C.ledAmber : C.muted).child(`TALL GRASS ${list.length} / ${WILD_MAX}`)))
          .when(embedded, el => el.child(div().id("enc-back").h(24).px(8).flex_none().flex().items_center().rounded(4)
            .bg(C.panel).border_1().border_color(C.line).text_size(10.5).font_semibold().text_color(C.cream)
            .cursor_pointer().tooltip("Return to terminals (Esc)")
            .hover(s => s.bg(C.raised).border_color(C.cyan))
            .on_click(close)
            .child("\u2190 Terminals")))
          .when(Boolean(overlay) || embedded, el => el.child(div().id("enc-x").size(28).flex().items_center().justify_center()
            .rounded(5).bg(C.panel).border_1().border_color(C.line).cursor_pointer()
            .hover(el => el.bg(C.crimson).border_color(C.crimsonHi)).on_click(close)
            .child(svg("mods/pane/close.svg").size(12).text_color(C.cream))))))
      // Seamless Widescreen Body (or stacked on narrow)
      .when(wide, el => el.child(div().flex().flex_row().items_stretch().flex_1().w_full().min_h(0).min_w(0)
        .child(this.battleArena(shown, e, ended, name, caught, party, shiny, statusText, true))
        .child(commandDeck())))
      .when(!wide, el => el.child(v_flex().id("enc-narrow-scroll").flex_1().w_full().min_h(0).overflow_y_scrollbar()
        .child(this.battleArena(shown, e, ended, name, caught, party, shiny, statusText, false))
        .child(commandDeck())));
  }
}
