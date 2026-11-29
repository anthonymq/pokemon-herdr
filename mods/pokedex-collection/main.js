import { View, div, image, svg } from "gpui-kit";
import { h_flex, v_flex, InputState, Input } from "gpui-base";
import { shared, props, closeOverlay, nextCommand } from "herdr";
import { POKEMON } from "./pokemon.js";
import { game, nameOf, projectLabel, PARTY_MAX } from "./game.js";
import { call, shareOnX } from "./server.js";

const CAUGHT = "pokedex.caught";
// Kanto MK-I Gen 1 Field Encyclopedia palette
const C = {
  crimson: "#c41e3a",
  crimsonDark: "#7a0e22",
  crimsonDeep: "#4d0815",
  crimsonHi: "#e8475f",
  bezelHi: "#f8f4ea",
  key: "#252a30",
  keyEdge: "#14171b",
  screenDeep: "#0e1a15",
  screen: "#13221c",
  panel: "#192e25",
  raised: "#234033",
  line: "#2b4d3e",
  lcd: "#d6ecb6",
  ink: "#173026",
  cream: "#f8f2e4",
  creamSoft: "#f5c2ca",
  cyan: "#2cc8ff",
  lensRim: "#0c6ba3",
  lensGlint: "#e8fbff",
  muted: "#96b0a0",
  dim: "#658072",
  gold: "#f0c75e",
  ledRed: "#ff4757",
  ledAmber: "#ffc845",
  ledGreen: "#4ce68a",
};
const CELL_W = 94, CELL_H = 94;
const PIXEL = "PxPlus IBM VGA 8x16";
const ART = "mods/pokedex-console/art";
const isGen1 = id => Number.isInteger(id) && id >= 1 && id <= 151;

export default class PokedexCollection extends View {
  init(_props, cx) {
    const selected = props()?.pokemon;
    this.query = isGen1(selected) ? String(selected) : "";
    this.project = props()?.project ?? null;
    this.partner = props()?.partner ?? null;
    this.label = props()?.label ?? this.project;
    this.partyMode = !this.project && Boolean(props()?.party);
    this.picking = Boolean(this.project) || this.partyMode;
    this.caughtOnly = this.picking;
    this.width = 820;
    this.error = "";
    this.input = InputState.new({
      placeholder: "Search Pokemon by name or #001\u2013151...",
      value: this.query,
    });
    this.input.on("change", (_event, cx) => {
      this.query = this.input.value();
      cx.notify();
    });
    this.input.focus();
    cx.spawn(async cx => {
      for (;;) {
        await this.command(await nextCommand());
        cx.notify();
      }
    });
  }

  caught() {
    return shared(CAUGHT) ?? [];
  }

  setCaught(id, caught) {
    if (!isGen1(id)) {
      this.error = "Choose a Pokemon number from 001 to 151.";
      return;
    }
    this.error = "";
    const current = this.caught();
    if (current.includes(id) === caught) return;
    return call(caught ? "catch" : "release", id).catch((error) => { this.error = error.message; });
  }

  command(command) {
    switch (command) {
      case "focus":
        this.input.focus();
        return;
      case "show-all":
        this.caughtOnly = false;
        return;
      case "show-caught":
        this.caughtOnly = true;
        return;
      default: {
        if (command.startsWith("search-")) {
          this.query = command.slice(7);
          this.input.set_value(this.query);
          return;
        }
        const match = /^(catch|release)-(\d+)$/.exec(command);
        if (!match) {
          this.error = "Use release-<number>, or catch-<number> (debug server only), from 001 to 151.";
          return;
        }
        return this.setCaught(Number(match[2]), match[1] === "catch");
      }
    }
  }

  visible() {
    const query = this.query.trim().toLowerCase().replace(/^#/, "");
    const number = /^\d+$/.test(query) ? Number(query) : null;
    const caught = this.caught();
    return POKEMON.filter(p =>
      (!(this.caughtOnly || this.picking) || caught.includes(p.id)) &&
      (!query || (number !== null ? p.id === number : p.name.toLowerCase().includes(query))));
  }

  miniLens() {
    return div().size(26).flex_none().rounded(13).bg(C.crimsonDeep).p(2)
      .child(div().size_full().rounded(11).bg(C.bezelHi).p(2)
        .child(div().size_full().rounded(9).bg(C.lensRim).p(1.5)
          .child(div().relative().size_full().rounded(8).bg(C.cyan)
            .child(div().absolute().top(1.5).left(2).w(5).h(3.5).rounded(3).bg(C.lensGlint)))));
  }

  miniLed(color) {
    return div().size(8).flex_none().rounded(4).bg(C.crimsonDeep).p(1)
      .child(div().relative().size_full().rounded(3).bg(color)
        .child(div().absolute().top(0.5).left(1).size(2).rounded(1).bg("#ffffff").opacity(0.85)));
  }

  segment(id, label, active, onClick) {
    return div().id(id).h_full().px(12).flex_none().flex().items_center().rounded(4)
      .bg(active ? C.lcd : C.screen).text_color(active ? C.ink : C.muted).text_size(11.5).font_semibold()
      .cursor_pointer().when(!active, el => el.hover(el => el.bg(C.raised).text_color(C.cream))).on_click(onClick).child(label);
  }

  button(id, label, tip, onClick) {
    return div().id(id).h(26).px(11).flex_none().flex().items_center().rounded(5)
      .bg(C.lcd).border_1().border_color(C.crimsonDeep).border_b(2).text_color(C.ink)
      .text_size(11.5).font_semibold().cursor_pointer().when(Boolean(tip), el => el.tooltip(tip))
      .hover(el => el.bg(C.cyan)).on_click(onClick).child(label);
  }

  share(cx) {
    this.message = "Opening X...";
    cx.spawn(async (cx) => {
      try { this.message = await shareOnX(); } catch (error) { this.message = `Share failed: ${error.message}`; }
      cx.notify();
    });
  }

  choose(id) {
    call("setPartner", this.project, id)
      .then(() => closeOverlay(props().overlay), (error) => { this.error = error.message; });
  }

  toggleParty(id, cx) {
    const party = game().party;
    const next = party.includes(id) ? party.filter(x => x !== id) : [...party, id];
    if (!next.length) { this.error = "Your party needs at least one Pokemon."; return; }
    if (next.length > PARTY_MAX) { this.error = `A party holds ${PARTY_MAX}. Take one out first.`; return; }
    this.error = "";
    cx.spawn(async (cx) => {
      try { await call("setParty", next); } catch (error) { this.error = error.message; }
      cx.notify();
    });
  }

  card(p, caught, shiny) {
    const selected = caught.includes(p.id);
    const gold = shiny.includes(p.id);
    const mascot = Boolean(this.project) && p.id === this.partner;
    const slot = this.partyMode ? game().party.indexOf(p.id) : -1;
    const tag = mascot ? "MASCOT" : slot === 0 ? "LEAD" : slot > 0 ? "PARTY" : null;
    const lit = (!this.picking && this.picked === p.id) || Boolean(tag);
    const clickable = selected && (this.partyMode || (!this.picking) || (Boolean(this.project) && !mascot));
    const borderCol = gold ? C.gold : mascot ? C.crimsonHi : lit ? C.cyan : selected ? C.line : "#1b2e26";
    return v_flex().id(`pokemon-${p.id}`).relative().flex_1().min_w(0).h(CELL_H).overflow_hidden().rounded(6)
      .bg(selected ? (lit ? C.raised : C.panel) : C.screen)
      .border_1().border_color(borderCol)
      .when(clickable, el => el.cursor_pointer().hover(s => s.bg(C.raised).border_color(gold ? C.gold : C.cyan)))
      .when(Boolean(this.project) && selected && !mascot, el => el.on_click(() => this.choose(p.id)))
      .when(this.partyMode && selected, el => el.on_click((_e, cx) => { this.toggleParty(p.id, cx); cx.notify(); }))
      .when(!this.picking && selected, el => el
        .on_click((_e, cx) => { this.picked = this.picked === p.id ? null : p.id; cx.notify(); }))
      .when(selected, el => el.child(div().h(2).w_full().bg(gold ? C.gold : mascot ? C.crimsonHi : lit ? C.cyan : C.lcd + "55")))
      .child(v_flex().flex_1().px(5).py(4).gap(1).items_center()
        .child(h_flex().w_full().h(12).justify_between().items_center()
          .child(div().font_family(PIXEL).text_size(10).text_color(selected ? C.lcd : C.dim).child(`#${String(p.id).padStart(3, "0")}`))
          .when(Boolean(tag), el => el.child(div().px(3).rounded(2).bg(C.screenDeep).text_size(8.5).font_bold().text_color(mascot ? C.crimsonHi : C.gold).child(tag)))
          .when(!tag && gold, el => el.child(div().text_size(10).text_color(C.gold).child("\u2726")))
          .when(!tag && !gold && selected, el => el.child(image(`${ART}/pokeball.svg`).size(10).flex_none())))
        .child(div().relative().size(48).flex().items_center().justify_center()
          .when(selected, el => el.child(image(`${ART}/pokeball-watermark-light.svg`).absolute().size(40).opacity(0.9)))
          .child(image(`mods/pokedex-agents/pokemon/${p.id}.png`).size(46).flex_none().when(!selected, el => el.opacity(0.32))))
        .child(div().max_w_full().truncate().text_size(11).text_color(selected ? C.cream : C.dim)
          .when(selected, el => el.font_semibold()).child(p.name)));
  }

  entry() {
    const id = this.picked;
    if (!id || !this.caught().includes(id)) return null;
    const e = game().dex[id];
    const how = {
      wild: "caught in the wild", evolved: "evolved", met: "met when an agent opened",
      starter: "chosen as your starter", gift: "received as a trainer gift", partner: "a project's partner before the party",
    }[e?.how];
    const parts = [];
    if (e) parts.push(`${how ?? "caught"} ${new Date(e.at).toLocaleDateString()}`, e.project ? `in ${projectLabel(e.project)}` : "");
    else parts.push("caught before the Pokedex kept entries");
    if (game().shiny.includes(id)) parts.push("\u2726 shiny");
    return { id, title: `#${String(id).padStart(3, "0")} ${nameOf(id)}`, detail: parts.filter(Boolean).join(" \u00b7 ") };
  }

  render() {
    const caught = this.caught();
    const shiny = game().shiny;
    const matches = this.visible();
    const columns = Math.max(1, Math.min(8, Math.floor((this.width - 42) / CELL_W)));
    const filtered = this.caughtOnly || this.picking || this.query.trim() !== "";
    const pct = Math.round((caught.length / 151) * 100);
    const inspected = this.entry();
    const rows = [];
    for (let i = 0; i < matches.length; i += columns) {
      const cells = matches.slice(i, i + columns);
      rows.push(h_flex().h(CELL_H).flex_none().gap(5)
        .children(cells.map(p => this.card(p, caught, shiny)))
        .children(Array.from({ length: columns - cells.length }, () => div().flex_1().min_w(0))));
    }

    return v_flex().id("pokedex-collection").size_full().min_w(0).min_h(0).overflow_hidden()
      .bg(C.screenDeep).border(3).border_color(C.crimson).rounded(10).text_color(C.cream).font_family("Geist")
      .on_size_change((size, cx) => {
        this.width = size.width;
        cx.notify();
      })
      .on_key_down((e, cx) => {
        if (this.picking || e.keystroke !== "ctrl-s") return;
        this.share(cx);
        cx.stop_propagation();
        cx.notify();
      })
      // Signature Gen 1 Pokedex Crimson Hardware Top Lid
      .child(v_flex().flex_none().bg(C.crimson).border_b(2).border_color(C.crimsonDeep)
        .child(div().h(1.5).w_full().bg(C.crimsonHi).opacity(0.75))
        .child(h_flex().h(42).px(14).gap(10).items_center()
          .child(this.miniLens())
          .child(h_flex().gap(4).items_center()
            .child(this.miniLed(C.ledRed))
            .child(this.miniLed(C.ledAmber))
            .child(this.miniLed(C.ledGreen)))
          .child(div().flex_1().min_w(0).truncate().font_family(PIXEL).text_size(20).text_color(C.cream)
            .child(this.project ? `CHOOSE MASCOT \u00b7 ${String(this.label).toUpperCase()}` : this.partyMode ? "CHOOSE YOUR PARTY" : "KANTO POKEDEX"))
          .child(h_flex().flex_none().h(24).px(8).gap(6).items_center().rounded(5).bg(C.crimsonDark).border_1().border_color(C.crimsonDeep)
            .child(image(`${ART}/pokeball.svg`).size(13).flex_none())
            .child(div().font_family(PIXEL).text_size(13).text_color(C.cream).child(`${caught.length} / 151`))
            .child(div().text_size(10.5).font_semibold().text_color(C.creamSoft).child(`${pct}%`)))
          .when(!this.picking && Boolean(this.message), el => el.child(div().flex_none().text_size(11).text_color(C.creamSoft).child(this.message)))
          .when(!this.picking, el => el.child(this.button("collection-share", "Share on X", "Post your progress on X (Ctrl-S)",
            (_e, cx) => { this.share(cx); cx.notify(); })))
          .when(Boolean(props()?.overlay), el => el.child(div().id("collection-close").size(26)
            .flex_none().flex().items_center().justify_center().rounded(5)
            .bg(C.key).border_1().border_color(C.keyEdge).cursor_pointer()
            .hover(el => el.bg(C.ledRed).border_color(C.crimsonDeep))
            .on_click(() => closeOverlay(props().overlay))
            .child(svg("mods/pane/close.svg").size(12).text_color(C.cream))))))
      // Completion meter strip
      .child(div().h(4).w_full().flex_none().bg(C.screen)
        .child(div().h_full().bg(caught.length === 151 ? C.gold : C.cyan).w(`${(caught.length / 151) * 100}%`)))
      // Main tactical screen interior
      .child(v_flex().flex_1().min_h(0).p(12).gap(8)
        .when(this.picking, el => el.child(div().flex_none().px(10).py(6).rounded(5).bg(C.panel).border_1().border_color(C.line)
          .text_size(11.5).text_color(C.muted)
          .child(this.project
            ? "Pick one of your caught Pokemon to stand on this project's cards. A mascot is for show: XP goes to your party's lead."
            : `Click a catch to add it to your party (up to ${PARTY_MAX}) or take it out. The lead earns XP; Day Care gets 25%.`)))
        // Search & All/Caught controls
        .child(h_flex().h(34).flex_none().gap(8).items_center()
          .child(h_flex().flex_1().min_w(0).h_full().px(10).gap(8).items_center().rounded(6)
            .bg(C.panel).border_1().border_color(C.line)
            .child(svg("mods/workspace-chrome/search.svg").size(14).flex_none().text_color(C.cyan))
            .child(Input.new(this.input).flex_1().min_w(0).h_full().text_size(13).text_color(C.cream)))
          .when(!this.picking, el => el.child(h_flex().h_full().flex_none().p(3).gap(3).rounded(6)
            .bg(C.panel).border_1().border_color(C.line)
            .child(this.segment("collection-all", "All 151", !this.caughtOnly, (_event, cx) => { this.caughtOnly = false; cx.notify(); }))
            .child(this.segment("collection-caught", `Caught (${caught.length})`, this.caughtOnly, (_event, cx) => { this.caughtOnly = true; cx.notify(); })))))
        // Command error always takes priority over specimen inspector
        .when(Boolean(this.error), el => el.child(h_flex().flex_none().px(10).py(5).gap(8).items_center().rounded(5)
          .bg("#3d121d").border_1().border_color(C.ledRed)
          .child(div().flex_1().min_w(0).truncate().text_size(11.5).font_semibold().text_color("#ffb9b1").child(this.error))))
        // Specimen inspector / hint bar
        .when(Boolean(inspected), el => el.child(h_flex().flex_none().px(10).py(6).gap(10).items_center().rounded(6)
          .bg(C.panel).border_1().border_color(C.cyan + "88")
          .child(div().size(32).flex_none().rounded(5).bg(C.screen).flex().items_center().justify_center()
            .child(image(`mods/pokedex-agents/pokemon/${inspected.id}.png`).size(32).flex_none()))
          .child(v_flex().flex_1().min_w(0).gap(1)
            .child(div().font_family(PIXEL).text_size(14).text_color(C.lcd).child(inspected.title))
            .child(div().truncate().text_size(11.5).text_color(C.cream).child(inspected.detail)))
          .when(filtered, el => el.child(div().flex_none().text_size(11).text_color(C.muted).child(`${matches.length} shown`)))))
        .when(!inspected && !this.error, el => el.child(h_flex().h(16).flex_none().gap(8).items_center().text_size(11)
          .child(div().flex_1().min_w(0).truncate().text_color(C.muted)
            .child(this.picking ? "" : "Click any caught Pokemon to inspect its field entry."))
          .when(filtered, el => el.child(div().flex_none().text_color(C.muted).child(`${matches.length} shown`)))))
        // Grid
        .child(v_flex().id("collection-grid").flex_1().min_h(0).gap(5).pr(4)
          .overflow_y_scrollbar().mode("always")
          .children(rows)
          .when(matches.length === 0, el => el.child(v_flex().flex_1().items_center()
            .justify_center().gap(8).py(30)
            .child(image(`${ART}/pokeball.svg`).size(32).opacity(0.65))
            .child(div().font_family(PIXEL).text_size(16).text_color(C.cream)
              .child(this.caughtOnly && caught.length === 0 ? "NO CATCHES YET" : "NO POKEMON FOUND"))
            .child(div().text_size(12).text_color(C.muted).child("Choose All 151 or search a name or number from 001 to 151."))
            .child(this.button("collection-reset-filter", "Show all 151", null,
              (_event, cx) => {
                this.query = "";
                this.input.set_value("");
                this.caughtOnly = false;
                cx.notify();
              }))))));
  }
}
