import { View, div, image, svg } from "gpui-kit";
import { h_flex, v_flex, InputState, Input } from "gpui-base";
import { shared, props, closeOverlay, nextCommand, settings, run } from "herdr";
import { POKEMON } from "./pokemon.js";
import { game, nameOf, memberKey, memberName, mascotShiny, projectLabel, PARTY_MAX, levelOf, progress } from "./game.js";
import { call, shareOnX, syncState } from "./server.js";
import { TYPE_STYLE, LEGENDARY_HINT, typesOf, primaryTypeStyle, categoryOf, chainOf } from "./meta.js";

const CAUGHT = "pokedex.caught";
// Silph OS integrated display palette (native screen inside the Kanto MK-I Pokedex hardware)
const C = {
  surface: "#0c1713",
  screenDeep: "#0e1a15",
  header: "#13231d",
  screen: "#13221c",
  panel: "#182c24",
  raised: "#223d32",
  line: "#2b4d3e",
  lineSoft: "#1e362c",
  frame: "#356352",
  crimson: "#c41e3a",
  crimsonHi: "#e8475f",
  lcd: "#d6ecb6",
  lcdHi: "#eaf7d5",
  lcdShade: "#b5d191",
  ink: "#173026",
  cream: "#f8f2e4",
  cyan: "#2cc8ff",
  muted: "#90ab9c",
  dim: "#5e7a6c",
  gold: "#f0c75e",
  ledRed: "#ff4757",
  ledAmber: "#ffc845",
  ledGreen: "#4ce68a",
};
const CELL_W = 104, CELL_H = 104;
const PIXEL = "PxPlus IBM VGA 8x16";
const ART = "mods/pokedex-console/art";
const isGen1 = id => Number.isInteger(id) && id >= 1 && id <= 151;
const countsFor = (key, g) => key < 0 ? g.captures.shiny : g.captures.classic;
const ownsForm = (key, caught, g) => {
  const id = Math.abs(key);
  return caught.has(id) && Object.hasOwn(countsFor(key, g), id);
};

export default class PokedexCollection extends View {
  init(_props, cx) {
    this.handle = cx.focus_handle();
    const selected = props()?.pokemon;
    this.query = isGen1(selected) ? String(selected) : "";
    this.project = props()?.project ?? null;
    this.partner = props()?.partner ?? null;
    this.label = props()?.label ?? this.project;
    this.partyMode = !this.project && Boolean(props()?.party);
    this.picking = Boolean(this.project) || this.partyMode;
    this.returnTo = "work-body";
    this.lastReqSeq = 0;
    this.applyingReq = false;
    // filterMode: "all" | "caught" | "missing"
    this.filterMode = "all";
    this.shinyOnly = false;
    this.shinyDex = !this.picking && props()?.shiny === true;
    this.picked = this.initialPick(selected);
    this.width = 1040;
    this.error = "";
    this.input = InputState.new({
      placeholder: "Search name, #001\u2013151, or type (fire, water...)",
      value: this.query,
    });
    this.input.on("change", (_event, cx) => {
      if (this.applyingReq) return;
      this.query = this.input.value();
      this.error = "";
      this.syncPick();
      cx.notify();
    });
    if (!props()?.embedded) this.input.focus();
    cx.spawn(async cx => {
      for (;;) {
        await this.command(await nextCommand());
        cx.notify();
      }
    });
  }

  closeScreen() {
    const overlay = props()?.overlay;
    if (overlay) closeOverlay(overlay);
    else run("layout.select", { stack: "screen", child: this.returnTo || "work-body" });
  }

  applyReq(req) {
    if (!req?.seq || req.seq === this.lastReqSeq) return false;
    this.lastReqSeq = req.seq;
    this.project = req.project ?? null;
    this.partner = req.partner ?? null;
    this.label = req.label ?? this.project;
    this.partyMode = !this.project && (req.mode === "party" || Boolean(req.party));
    this.picking = Boolean(this.project) || this.partyMode;
    this.returnTo = req.returnTo ?? "work-body";
    this.filterMode = "all";
    this.shinyOnly = false;
    this.shinyDex = !this.picking && req.shiny === true;
    const selected = req.pokemon;
    this.query = isGen1(selected) ? String(selected) : "";
    this.applyingReq = true;
    this.input.set_value(this.query);
    this.applyingReq = false;
    this.error = "";
    this.message = "";
    this.picked = this.initialPick(selected);
    return true;
  }

  caught() {
    return shared(CAUGHT) ?? [];
  }

  initialPick(selected) {
    const id = isGen1(selected) ? selected : this.partner;
    if (isGen1(id)) return memberKey(id, this.project ? mascotShiny(id) : this.shinyDex);
    if (this.picking) return this.visible()[0] ?? null;
    const g = game();
    const counts = this.shinyDex ? g.captures.shiny : g.captures.classic;
    const first = this.caught().find(id => Object.hasOwn(counts, id));
    return memberKey(first ?? 1, this.shinyDex);
  }

  selectDex(shiny, cx) {
    this.shinyDex = shiny;
    if (this.picked) this.picked = memberKey(Math.abs(this.picked), shiny);
    this.setFilter("all", cx);
  }

  setFilter(mode, cx) {
    if (this.partyMode) this.shinyOnly = mode === "shiny";
    else this.filterMode = mode;
    this.error = "";
    this.syncPick();
    cx?.notify();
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

  syncPick() {
    const matches = this.visible();
    if (matches.length && !matches.includes(this.picked)) this.picked = matches[0];
  }

  command(command) {
    switch (command) {
      case "focus":
        this.error = "";
        this.input.focus();
        return;
      case "show-all":
        return this.setFilter("all");
      case "show-caught":
        if (!this.picking) this.setFilter("caught");
        return;
      case "show-missing":
        if (!this.picking) this.setFilter("missing");
        return;
      case "show-shiny":
        if (this.partyMode) this.setFilter("shiny");
        else if (!this.picking) this.selectDex(true);
        return;
      default: {
        if (command.startsWith("search-")) {
          this.error = "";
          this.query = command.slice(7);
          this.input.set_value(this.query);
          this.syncPick();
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

  visible(g = game(), caught = new Set(this.caught())) {
    const query = this.query.trim().toLowerCase().replace(/^#/, "");
    const number = /^\d+$/.test(query) ? Number(query) : null;
    const matches = [];
    const shinyKeys = this.partyMode && !this.shinyOnly ? [] : null;
    const { classic, shiny } = g.captures;
    for (const { id, name } of POKEMON) {
      if (this.picking && !caught.has(id)) continue;
      if (query && (number !== null
        ? id !== number
        : !name.toLowerCase().includes(query) && !(query.length >= 2 && typesOf(id).some(t => t.toLowerCase().startsWith(query))))) continue;

      if (this.partyMode) {
        if (!this.shinyOnly && Object.hasOwn(classic, id)) matches.push(memberKey(id));
        if (Object.hasOwn(shiny, id)) (shinyKeys ?? matches).push(memberKey(id, true));
      } else if (this.project) {
        const key = memberKey(id, mascotShiny(id, g));
        if (Object.hasOwn(countsFor(key, g), id)) matches.push(key);
      } else {
        const key = memberKey(id, this.shinyDex);
        if (this.filterMode === "all" || ownsForm(key, caught, g) === (this.filterMode === "caught")) matches.push(key);
      }
    }
    if (shinyKeys) matches.push(...shinyKeys);
    return matches;
  }

  typePill(typeName, small = false, clickable = false) {
    const st = TYPE_STYLE[typeName] ?? TYPE_STYLE.NORMAL;
    return div().flex_none().px(small ? 5 : 8).py(small ? 1 : 2).rounded(4)
      .bg(st.bg).border_1().border_color(st.border + "bb")
      .font_family(PIXEL).text_size(small ? 9.5 : 11).line_height(small ? "10px" : "11px")
      .text_color(st.text)
      .when(clickable, el => el.cursor_pointer().tooltip(`Filter catalog by ${typeName} type`)
        .hover(s => s.border_color(C.cyan))
        .on_click((_e, cx) => {
          this.query = typeName.toLowerCase();
          this.input.set_value(this.query);
          this.error = "";
          this.syncPick();
          cx.notify();
        }))
      .child(typeName);
  }

  segment(id, label, active, onClick) {
    return div().id(id).h_full().px(9).flex_none().flex().items_center().rounded(4)
      .bg(active ? C.lcd : C.screen).text_color(active ? C.ink : C.muted)
      .font_family(PIXEL).text_size(11).line_height("11px")
      .cursor_pointer().when(!active, el => el.hover(el => el.bg(C.raised).text_color(C.cream))).on_click(onClick).child(label);
  }

  button(id, label, tip, onClick, { h = 30, px = 11, textSize = 11.5 } = {}) {
    return div().id(id).h(h).px(px).flex_none().flex().items_center().rounded(4)
      .bg(C.lcd).border_1().border_color("#9eb87e").border_b(2).text_color(C.ink)
      .font_family(PIXEL).text_size(textSize).line_height(`${textSize}px`).cursor_pointer().when(Boolean(tip), el => el.tooltip(tip))
      .hover(el => el.bg(C.cyan).border_color(C.cyan).text_color(C.ink)).on_click(onClick).child(label);
  }

  navKey(id, label, onClick, disabled = false) {
    return div().id(id).flex_1().h(28).flex().items_center().justify_center().rounded(4)
      .bg(disabled ? C.screen : C.panel).border_1().border_color(disabled ? C.lineSoft : C.line)
      .font_family(PIXEL).text_size(11).line_height("11px")
      .text_color(disabled ? C.dim : C.cream)
      .when(!disabled, el => el.cursor_pointer().hover(s => s.bg(C.raised).border_color(C.cyan)).on_click(onClick))
      .child(label);
  }

  share(cx) {
    this.message = "Opening X...";
    cx.spawn(async (cx) => {
      try { this.message = await shareOnX(); } catch (error) { this.message = `Share failed: ${error.message}`; }
      cx.notify();
    });
  }

  choose(id, cx) {
    if (this.saving) return;
    this.saving = true;
    this.error = "";
    const project = this.project;
    const request = this.lastReqSeq;
    cx.spawn(async (cx) => {
      try {
        await call("setPartner", project, id);
        await syncState();
        if (this.lastReqSeq === request) this.closeScreen();
      } catch (error) {
        this.error = error.message;
      } finally {
        this.saving = false;
        cx.notify();
      }
    });
  }

  toggleParty(key, cx) {
    if (this.saving) return;
    const adding = !game().party.includes(key);
    this.saving = true;
    this.error = "";
    cx.spawn(async (cx) => {
      try {
        const state = await syncState();
        const party = state["pokedex.game"]?.party ?? [];
        if (party.includes(key) === adding) return;
        const next = adding ? [...party, key] : party.filter(member => member !== key);
        if (!next.length) throw new Error("Your party needs at least one Pokemon.");
        if (next.length > PARTY_MAX) throw new Error(`A party holds ${PARTY_MAX}. Take one out first.`);
        await call("setParty", next);
        await syncState();
      } catch (error) {
        this.error = error.message;
      } finally {
        this.saving = false;
        cx.notify();
      }
    });
  }

  // Left Specimen Inspector Pane: Integrated Optical LCD Viewport + Gen 1 Spec Sheet
  inspectorPane(key, caught, g, matches) {
    const id = Math.abs(key);
    const name = memberName(key);
    const isShiny = key < 0;
    const isCaught = ownsForm(key, caught, g);
    const counts = countsFor(key, g);
    const types = typesOf(id);
    const chain = chainOf(id);
    const first = g.dex[id];
    const entry = Boolean(first?.shiny) === isShiny ? first : null;
    const xp = g.pokemon[key] ?? 0;
    const prog = isCaught ? progress(xp) : null;
    const inParty = g.party.indexOf(key);
    const isMascot = Boolean(this.project) && id === this.partner;
    const isEeveeBranch = chain.length === 4 && chain[0].id === 133;

    const howMap = {
      wild: "Caught in the wild",
      evolved: "Evolved in your party",
      met: "Met when an agent opened",
      starter: "Chosen as your starter",
      gift: "Received as a trainer gift",
      partner: "Project partner",
    };
    const captureLine = isCaught
      ? (entry
        ? [howMap[entry.how] ?? "Registered", new Date(entry.at).toLocaleDateString(), entry.project ? `in ${projectLabel(entry.project)}` : ""].filter(Boolean).join(" / ")
        : (counts[id] ? "Caught in the wild" : "Registered"))
      : (LEGENDARY_HINT[id] ?? "Unregistered specimen. Encounter in tall grass or evolve an earlier form.");

    const selfStepIdx = chain.findIndex(s => s.id === id);
    const preStep = selfStepIdx > 0 ? (isEeveeBranch ? chain[0] : chain[selfStepIdx - 1]) : null;
    const scannerSignal = LEGENDARY_HINT[id]
      ? "LEGENDARY MILESTONE"
      : preStep
        ? `EVOLVE ${nameOf(preStep.id).toUpperCase()} (${chain[selfStepIdx].via})`
        : "TALL GRASS WILD SIGNAL";

    const idx = matches.indexOf(key);
    const canStep = matches.length > 1 || (matches.length === 1 && idx < 0);
    // Inspecting a relative can leave the search results; continue in classic-then-shiny order.
    const order = k => this.partyMode && k < 0 ? 151 - k : Math.abs(k);
    const after = idx < 0 ? matches.findIndex(k => order(k) > order(key)) : idx + 1;
    const before = idx < 0 ? (after < 0 ? matches.length : after) - 1 : idx - 1;
    const prevKey = matches[before] ?? matches[matches.length - 1];
    const nextKey = matches[after] ?? matches[0];

    const evoNode = (step, w, spriteSize) => {
      const stepKey = memberKey(step.id, this.project ? mascotShiny(step.id, g) : isShiny);
      const active = stepKey === key;
      const own = ownsForm(stepKey, caught, g);
      return v_flex().id(`evo-${stepKey}`).flex_none().w(w).py(3).px(2).items_center().rounded(5)
        .bg(active ? C.raised : C.panel).border_1().border_color(active ? C.cyan : C.line + "88")
        .tooltip(`#${String(step.id).padStart(3, "0")} ${memberName(stepKey)}`)
        .when(own || !this.partyMode, el => el.cursor_pointer().hover(s => s.bg(C.raised).border_color(C.cyan))
          .on_click((_e, cx) => { this.picked = stepKey; cx.notify(); }))
        .child(image(`mods/pokedex-agents/pokemon/${stepKey < 0 ? "shiny/" : ""}${step.id}.png`).size(spriteSize).when(!own, el => el.opacity(0.35)))
        .child(div().max_w_full().truncate().text_size(8.5).text_color(active ? C.lcd : own ? C.cream : C.dim).child(nameOf(step.id)));
    };

    const evoBlock = isEeveeBranch
      ? v_flex().p(5).gap(3).items_center().rounded(6).bg(C.screen).border_1().border_color(C.line)
          .child(evoNode(chain[0], 68, 26))
          .child(h_flex().w_full().gap(4).justify_center()
            .children(chain.slice(1).map(branch => v_flex().flex_1().min_w(0).items_center().gap(1)
              .child(div().text_size(8).font_semibold().text_color(C.cyan).child(`\u2193 ${branch.via}`))
              .child(evoNode(branch, 68, 26)))))
      : chain.length === 1
        ? h_flex().p(7).gap(9).items_center().rounded(6).bg(C.screen).border_1().border_color(C.line)
            .child(evoNode(chain[0], 56, 32))
            .child(v_flex().flex_1().min_w(0).gap(1)
              .child(div().font_family(PIXEL).text_size(10.5).text_color(C.lcd).child("STANDALONE SPECIES"))
              .child(div().text_size(10).text_color(C.muted).child("Does not evolve in Gen I Kanto.")))
        : h_flex().p(6).gap(4).items_center().justify_center().rounded(6)
            .bg(C.screen).border_1().border_color(C.line)
            .children(chain.flatMap((step, i) => {
              const out = [];
              if (i > 0) {
                out.push(v_flex().flex_none().items_center().gap(1)
                  .child(div().text_size(9).text_color(C.dim).child("\u2192"))
                  .when(Boolean(step.via), el => el.child(div().text_size(8).font_semibold().text_color(C.cyan).child(step.via))));
              }
              out.push(evoNode(step, 62, 34));
              return out;
            }));

    return v_flex().w(304).flex_none().h_full().p(12).gap(10)
      .bg(C.screenDeep).border_r(1).border_color(C.lineSoft)
      // 1. Clean Optical Specimen Viewport (Backlit Sage-LCD when caught, Deep Radar when unseen)
      .child(v_flex().w_full().h(192).flex_none().rounded(8).overflow_hidden()
        .bg(isCaught ? C.lcd : C.screen)
        .border(1.5).border_color(isCaught ? (isShiny ? C.gold : C.lcdShade) : C.line)
        // Top LCD telemetry strip
        .child(h_flex().h(24).px(9).items_center().justify_between()
          .bg(isCaught ? C.ink + "14" : C.surface)
          .child(div().font_family(PIXEL).text_size(12.5).text_color(isCaught ? C.ink : C.muted)
            .child(`NO.${String(id).padStart(3, "0")}`))
          .child(h_flex().gap(4).items_center()
            .when(isShiny, el => el.child(div().px(5).py(0.5).rounded(3).bg(C.ink)
              .font_family(PIXEL).text_size(10).text_color(isCaught ? C.gold : C.muted).child("\u2726 SHINY")))
            .when(isCaught && !isShiny, el => el.child(image(`${ART}/pokeball.svg`).size(12).flex_none()))
            .when(isCaught, el => el.child(div().font_family(PIXEL).text_size(10.5).text_color(C.ink).child(`LV${prog.level}`)))
            .when(!isCaught, el => el.child(div().font_family(PIXEL).text_size(10).text_color(C.dim).child("UNSEEN")))))
        // Center Pokemon stage with watermark & ground pad
        .child(div().relative().flex_1().w_full().flex().items_center().justify_center().overflow_hidden()
          .child(image(`${ART}/specimen-reticle.svg`).absolute().w(268).h(136).opacity(isCaught ? 0.65 : 0.35))
          .child(image(`${ART}/${isCaught ? "pokeball-watermark" : "pokeball-watermark-light"}.svg`).absolute().size(104).opacity(isCaught ? 0.85 : 0.7))
          .child(div().absolute().bottom(18).w(134).h(16).rounded(8)
            .bg(isCaught ? C.lcdShade : C.panel).border_1().border_color(isCaught ? C.ink + "2a" : C.line))
          .child(image(`mods/pokedex-agents/pokemon/${isShiny ? "shiny/" : ""}${id}.png`).size(112).mb(14)
            .when(!isCaught, el => el.opacity(0.32))
            .when(isCaught, el => el.loop("top", { from: 0, to: -4, period: 1050 }))))
        // Primary elemental type hairline
        .child(div().h(2).w_full().flex_none().bg(primaryTypeStyle(id).bar).opacity(isCaught ? 0.9 : 0.45))
        // Bottom classification strip
        .child(h_flex().h(22).px(8).items_center().justify_center()
          .bg(isCaught ? C.ink : C.surface)
          .child(div().truncate().font_family(PIXEL).text_size(10.5).text_color(isCaught ? C.lcd : C.muted)
            .child(categoryOf(id)))))
      // 2. Scrollable Spec Sheet Area
      .child(v_flex().id("collection-inspector-scroll").flex_1().min_h(0).gap(9).overflow_y_scrollbar()
        // Species name & elemental types
        .child(v_flex().flex_none().gap(5)
          .child(h_flex().items_center().justify_between().gap(6)
            .child(div().truncate().font_family(PIXEL).text_size(19).line_height("19px").text_color(C.cream)
              .child(name.toUpperCase()))
            .when(inParty >= 0, el => el.child(div().px(6).py(1).rounded(3)
              .bg(inParty === 0 ? C.gold : C.panel).border_1().border_color(inParty === 0 ? C.gold : C.line)
              .font_family(PIXEL).text_size(10).text_color(inParty === 0 ? C.ink : C.lcd)
              .child(inParty === 0 ? "LEAD" : "PARTY"))))
          .child(h_flex().gap(5).items_center().children(types.map(t => this.typePill(t, false, true)))))
        // Evolution lineage
        .child(v_flex().flex_none().gap(4)
          .child(h_flex().gap(5).items_center()
            .child(div().size(4.5).rounded(3).bg(C.cyan))
            .child(div().font_family(PIXEL).text_size(10.5).text_color(C.muted).child("EVOLUTION LINE")))
          .child(evoBlock))
        // Field Log
        .child(v_flex().flex_none().gap(4)
          .child(h_flex().gap(5).items_center()
            .child(div().size(4.5).rounded(3).bg(isCaught ? C.ledGreen : C.dim))
            .child(div().flex_1().font_family(PIXEL).text_size(10.5).text_color(C.muted).child("FIELD LOG"))
            .when(!this.picking && isCaught, el => el.child(
              div().font_family(PIXEL).text_size(10.5).text_color(C.lcd).child(`${counts[id] ?? 0} CAUGHT`))))
          .child(div().p(8).rounded(6).bg(C.screen).border_1().border_color(C.line)
            .text_size(11).line_height("15px").text_color(isCaught ? C.cream : C.muted).child(captureLine)))
        // Training Data (caught) or Scanner Signal (unseen)
        .child(v_flex().flex_none().gap(4)
          .child(h_flex().gap(5).items_center()
            .child(div().size(4.5).rounded(3).bg(isCaught ? C.lcd : C.ledAmber))
            .child(div().font_family(PIXEL).text_size(10.5).text_color(C.muted)
              .child(isCaught ? "TRAINING DATA" : "SCANNER SIGNAL")))
          .when(isCaught, el => el.child(v_flex().p(8).gap(5).rounded(6).bg(C.screen).border_1().border_color(C.line)
            .child(h_flex().items_center().justify_between()
              .child(div().font_family(PIXEL).text_size(11).text_color(C.lcd).child(`LV ${prog.level}`))
              .child(div().text_size(10).font_semibold().text_color(inParty === 0 ? C.gold : inParty > 0 ? C.cyan : C.muted)
                .child(inParty === 0 ? "PARTY LEAD / 100% XP" : inParty > 0 ? "DAY CARE / 25% XP" : "IN PC STORAGE")))
            .child(div().h(5).w_full().flex().items_center().rounded(3).bg(C.surface).overflow_hidden()
              .child(div().h(5).rounded(3).bg(inParty === 0 ? C.gold : C.cyan).w(`${Math.max(4, Math.round(prog.into * 100))}%`)))
            .child(h_flex().items_center().justify_between().text_size(9.5).text_color(C.muted)
              .child(div().child(`${xp} TOTAL XP`))
              .child(div().child(prog.level >= 100 ? "MAX LEVEL" : `${Math.round(prog.into * 100)}% TO LV ${prog.level + 1}`)))))
          .when(!isCaught, el => el.child(h_flex().p(8).gap(7).items_center().rounded(6).bg(C.screen).border_1().border_color(C.line)
            .child(div().size(7).flex_none().rounded(4).bg(LEGENDARY_HINT[id] ? C.gold : C.ledAmber))
            .child(div().flex_1().min_w(0).truncate().font_family(PIXEL).text_size(10).text_color(C.cream).child(scannerSignal)))))
        // Picker primary CTA
        .when(Boolean(this.project) && isCaught && !isMascot, el => el.child(
          this.button("inspect-choose-mascot", `SET ${nameOf(id).toUpperCase()} AS MASCOT`, null, (_e, cx) => this.choose(id, cx)).w_full().justify_center()))
        .when(this.partyMode && isCaught, el => el.child(
          this.button("inspect-toggle-party", inParty >= 0 ? `REMOVE ${name.toUpperCase()} FROM PARTY` : `ADD ${name.toUpperCase()} TO PARTY`, null,
            (_e, cx) => { this.toggleParty(key, cx); cx.notify(); }).w_full().justify_center())))
      // 3. Integrated Screen Prev / Next Controls
      .child(h_flex().flex_none().gap(8).items_center().pt(2)
        .child(this.navKey("dex-prev", "\u25c0 PREV", (_e, cx) => { this.picked = prevKey; cx.notify(); }, !canStep))
        .child(this.navKey("dex-next", "NEXT \u25b6", (_e, cx) => { this.picked = nextKey; cx.notify(); }, !canStep)));
  }

  card(key, caught, g, activeKey) {
    const id = Math.abs(key);
    const isCaught = ownsForm(key, caught, g);
    const isShiny = key < 0;
    const gold = isCaught && isShiny;
    const mascot = Boolean(this.project) && id === this.partner;
    const slot = this.partyMode ? g.party.indexOf(key) : -1;
    const tag = mascot ? "MASCOT" : slot === 0 ? "LEAD" : slot > 0 ? "PARTY" : null;
    const inspected = activeKey === key;
    const typeStyle = primaryTypeStyle(id);
    const borderCol = inspected ? C.cyan : gold ? C.gold : mascot ? C.crimsonHi : isCaught ? C.line : C.lineSoft;
    const level = this.partyMode ? levelOf(g.pokemon[key]) : null;

    return v_flex().id(`pokemon-${key}`).relative().flex_1().min_w(0).h(CELL_H).overflow_hidden().rounded(6)
      .bg(isCaught ? (inspected || tag ? C.raised : "#1a3329") : (inspected ? "#172a22" : C.screen))
      .border(inspected ? 1.5 : 1).border_color(borderCol)
      .cursor_pointer()
      .hover(s => s.bg(isCaught ? C.raised : "#1a2f25").border_color(gold ? C.gold : C.cyan))
      .when(this.partyMode, el => el.tooltip(`${memberName(key)} / Lv${level}`))
      .on_click((_e, cx) => {
        this.picked = key;
        if (this.project && isCaught && !mascot) this.choose(id, cx);
        else if (this.partyMode && isCaught) this.toggleParty(key, cx);
        cx.notify();
      })
      .child(div().h(2.5).w_full().bg(inspected ? C.cyan : gold ? C.gold : isCaught ? typeStyle.bar : C.lineSoft))
      .child(v_flex().flex_1().px(5).py(4).gap(1).items_center()
        .child(h_flex().w_full().h(12).justify_between().items_center()
          .child(div().font_family(PIXEL).text_size(10).text_color(isCaught ? C.lcd : C.dim).child(`#${String(id).padStart(3, "0")}`))
          .when(Boolean(tag), el => el.child(div().px(3).rounded(2).bg(C.screenDeep).text_size(8.5).font_bold().text_color(mascot ? C.crimsonHi : C.gold).child(tag)))
          .when(!tag && gold, el => el.child(div().text_size(10).text_color(C.gold).child("\u2726")))
          .when(!tag && !gold && isCaught, el => el.child(image(`${ART}/pokeball.svg`).size(10.5).flex_none())))
        .child(div().relative().size(52).flex().items_center().justify_center()
          .when(isCaught, el => el.child(image(`${ART}/pokeball-watermark-light.svg`).absolute().size(42).opacity(0.92)))
          .child(image(`mods/pokedex-agents/pokemon/${isShiny ? "shiny/" : ""}${id}.png`).size(50).flex_none().when(!isCaught, el => el.opacity(0.30))))
        .child(div().max_w_full().truncate().text_size(11).text_color(isCaught ? C.cream : C.dim)
          .when(isCaught, el => el.font_semibold()).child(this.partyMode ? memberName(key) : nameOf(id)))
        .when(this.partyMode || (!this.picking && isCaught), el => el.child(div().font_family(PIXEL).text_size(9)
          .text_color(gold ? C.gold : C.muted).child(this.partyMode ? `LV ${level}` : `${countsFor(key, g)[id] ?? 0} CAUGHT`))));
  }

  render(cx) {
    const embedded = Boolean(props()?.embedded);
    if (embedded && this.applyReq(shared("pokedex.collection.req"))) {
      cx.spawn(async () => { this.input.focus(); });
    }
    const g = game();
    const caught = new Set(this.caught());
    const matches = this.visible(g, caught);
    const counts = this.shinyDex ? g.captures.shiny : g.captures.classic;
    let caughtCount = caught.size;
    if (!this.picking) {
      caughtCount = 0;
      for (const id of caught) if (Object.hasOwn(counts, id)) caughtCount++;
    }
    const compactWidth = this.width < 760;
    const gridAreaW = compactWidth ? this.width - 36 : this.width - 336;
    const columns = Math.max(2, Math.min(6, Math.floor(gridAreaW / CELL_W)));
    const filtered = this.filterMode !== "all" || this.picking || this.query.trim() !== "";
    const total = this.partyMode ? PARTY_MAX : 151;
    const count = this.partyMode ? g.party.length : caughtCount;
    const pct = (count / total) * 100;
    let activeKey = this.picked ?? matches[0];
    if (this.project && activeKey) {
      const id = Math.abs(activeKey);
      activeKey = memberKey(id, mascotShiny(id, g));
    } else if (this.partyMode && (!matches.length || (this.shinyOnly && !(activeKey < 0)) || !ownsForm(activeKey, caught, g))) {
      activeKey = matches[0];
    }
    const statusHint = this.project
      ? "Click a caught Pokemon to assign it as mascot."
      : this.partyMode
        ? "Click a caught Pokemon to add or remove it from your party."
        : compactWidth
          ? "Showing matching Kanto species."
          : "Click any specimen to inspect it on the left display.";
    const allCompleteMissing = !this.picking && this.filterMode === "missing" && caughtCount === 151 && !this.query.trim();
    const noShinies = matches.length === 0 && (
      (this.shinyDex && this.filterMode === "caught" && caughtCount === 0)
      || (this.shinyOnly && !Object.keys(g.captures.shiny).some(id => caught.has(Number(id))))
    );

    const rows = [];
    const appendRows = (start, end) => {
      for (let i = start; i < end; i += columns) {
        const row = h_flex().h(CELL_H).flex_none().gap(6);
        for (let j = i; j < i + columns; j++) {
          row.child(j < end ? this.card(matches[j], caught, g, activeKey) : div().flex_1().min_w(0));
        }
        rows.push(row);
      }
    };
    const shinyStart = this.partyMode ? matches.findIndex(key => key < 0) : -1;
    if (shinyStart < 0) appendRows(0, matches.length);
    else {
      appendRows(0, shinyStart);
      rows.push(div().pt(shinyStart ? 6 : 0).flex_none().font_family(PIXEL).text_size(12).text_color(C.gold).child("\u2726 SHINY"));
      appendRows(shinyStart, matches.length);
    }

    return v_flex().id("pokedex-collection").size_full().min_w(0).min_h(0).overflow_hidden()
      .bg(C.surface)
      .when(!embedded, el => el.border(1.5).border_color(C.frame).rounded(10).shadow_lg())
      .text_color(C.cream).font_family("Geist")
      .track_focus(this.handle)
      .on_size_change((size, cx) => {
        this.width = size.width / (Number(settings().zoom) || 1);
        cx.notify();
      })
      .on_key_down((e, cx) => {
        if (e.keystroke === "escape" && embedded) {
          this.closeScreen();
          cx.stop_propagation();
          return;
        }
        if (this.picking || e.keystroke !== "ctrl-s") return;
        this.share(cx);
        cx.stop_propagation();
        cx.notify();
      })
      // 1. Native Silph OS Visor Header (integrated inside the Pokedex screen)
      .child(v_flex().flex_none().bg(C.header)
        .child(div().h(2).w_full().bg(C.cyan))
        .child(h_flex().h(40).px(14).gap(8).items_center()
          .child(div().size(26).flex_none().rounded(5).bg(C.surface).border_1().border_color(C.line)
            .flex().items_center().justify_center()
            .child(image(`${ART}/pokeball.svg`).size(16).flex_none()))
          .child(v_flex().flex_1().min_w(0).gap(1)
            .child(div().truncate().font_family(PIXEL).text_size(18).line_height("18px").text_color(C.cream)
              .child(this.project ? `CHOOSE MASCOT / ${String(this.label).toUpperCase()}` : this.partyMode ? "CHOOSE YOUR PARTY" : "KANTO POKEDEX"))
            .child(div().text_size(9.5).font_semibold().text_color(C.muted)
              .child("SILPH OS ENCYCLOPEDIA / GEN I #001\u2013151")))
          .child(h_flex().flex_none().h(26).px(9).gap(6).items_center().rounded(4).bg(C.surface).border_1().border_color(C.line)
            .child(div().size(6).rounded(3).bg(count === total ? C.gold : C.cyan).flex_none())
            .child(div().font_family(PIXEL).text_size(12).text_color(C.cream).child(`${count} / ${total}`))
            .child(div().text_size(10.5).font_semibold().text_color(C.lcd).child(this.partyMode ? "IN PARTY" : `${Math.round(pct)}%`)))
          .when(!this.picking && Boolean(this.message), el => el.child(div().flex_none().text_size(11).text_color(C.muted).child(this.message)))
          .when(!this.picking, el => el.child(this.button("collection-share", "SHARE ON X", "Post your progress on X (Ctrl-S)",
            (_e, cx) => { this.share(cx); cx.notify(); }, { h: 26, px: 9, textSize: 11 })))
          .when(embedded && this.returnTo === "trainer-screen", el => el.child(div().id("collection-back").h(26).px(9).flex_none().flex().items_center().rounded(4)
            .bg(C.panel).border_1().border_color(C.line).font_family(PIXEL).text_size(11).line_height("11px").text_color(C.cream)
            .cursor_pointer().tooltip("Return to Trainer License (Esc)")
            .hover(s => s.bg(C.raised).border_color(C.cyan))
            .on_click(() => this.closeScreen())
            .child("\u2190 TRAINER")))
          .when((Boolean(props()?.overlay) || embedded) && !(embedded && this.returnTo === "trainer-screen"), el => el.child(div().id("collection-close").size(26)
            .flex_none().flex().items_center().justify_center().rounded(4)
            .bg(C.panel).border_1().border_color(C.line).cursor_pointer()
            .tooltip("Return to terminals (Esc)")
            .hover(el => el.bg(C.crimson).border_color(C.crimsonHi))
            .on_click(() => this.closeScreen())
            .child(svg("mods/pane/close.svg").size(12).text_color(C.cream)))))
        // Full-width subtle completion progress hairline
        .child(div().h(2).w_full().flex_none().flex().items_center().bg(C.lineSoft)
          .child(div().h(2).bg(count === total ? C.gold : C.cyan).w(`${Math.max(count > 0 ? 2 : 0, pct)}%`))))
      // 2. Seamless Split-Screen Body (Left Specimen Display + Right Catalog)
      .child(div().flex().flex_row().items_stretch().flex_1().w_full().min_h(0).min_w(0)
        .when(!compactWidth && isGen1(Math.abs(activeKey)), el => el.child(this.inspectorPane(activeKey, caught, g, matches)))
        .child(v_flex().flex_1().h_full().min_w(0).min_h(0).p(12).gap(9).bg(C.surface)
          .when(this.picking, el => el.child(div().flex_none().px(10).py(6).rounded(5).bg(C.panel).border_1().border_color(C.line)
            .text_size(11.5).text_color(C.muted)
            .child(this.project
              ? "Click a caught Pokemon to set it as this project's mascot. Mascots are cosmetic; XP goes to your party lead."
              : `Click a caught Pokemon to add or remove it from your party (up to ${PARTY_MAX}). Lead earns 100% XP; Day Care gets 25%.`)))
          .when(!this.picking, el => el.child(h_flex().h(28).flex_none().gap(4)
            .child(this.segment("collection-classic", "CLASSIC DEX", !this.shinyDex, (_e, cx) => this.selectDex(false, cx)))
            .child(this.segment("collection-shiny", "\u2726 SHINY DEX", this.shinyDex, (_e, cx) => this.selectDex(true, cx)))))
          // Search & Filter Controls
          .child(h_flex().h(34).flex_none().gap(8).items_center()
            .child(h_flex().flex_1().min_w(0).h_full().px(10).gap(8).items_center().rounded(6)
              .bg(C.screen).border_1().border_color(C.line)
              .on_key_down((e, cx) => {
                if (e.keystroke === "escape" && embedded) {
                  this.closeScreen();
                  cx.stop_propagation();
                }
              })
              .child(svg("mods/workspace-chrome/search.svg").size(14).flex_none().text_color(C.cyan))
              .child(Input.new(this.input).flex_1().min_w(0).h_full().text_size(12.5).text_color(C.cream))
              .when(Boolean(this.query), el => el.child(div().id("collection-clear-search").size(20).flex_none()
                .flex().items_center().justify_center().rounded(4).bg(C.panel).border_1().border_color(C.line)
                .cursor_pointer().tooltip("Clear search").text_color(C.muted)
                .hover(s => s.bg(C.raised).border_color(C.cyan).text_color(C.cream))
                .on_click((_e, cx) => {
                  this.query = "";
                  this.input.set_value("");
                  this.error = "";
                  this.syncPick();
                  cx.notify();
                })
                .child(svg("mods/pane/close.svg").size(10)))))
            .when(!this.picking, el => el.child(h_flex().h_full().flex_none().p(3).gap(3).rounded(6)
              .bg(C.screen).border_1().border_color(C.line)
              .child(this.segment("collection-all", "ALL 151", this.filterMode === "all", (_e, cx) => this.setFilter("all", cx)))
              .child(this.segment("collection-caught", `CAUGHT (${caughtCount})`, this.filterMode === "caught", (_e, cx) => this.setFilter("caught", cx)))
              .child(this.segment("collection-missing", "MISSING", this.filterMode === "missing", (_e, cx) => this.setFilter("missing", cx)))))
            .when(this.partyMode, el => el.child(h_flex().h_full().flex_none().p(3).gap(3).rounded(6)
              .bg(C.screen).border_1().border_color(C.line)
              .child(this.segment("party-all", "ALL", !this.shinyOnly, (_e, cx) => this.setFilter("all", cx)))
              .child(this.segment("party-shiny", "\u2726 SHINY ONLY", this.shinyOnly, (_e, cx) => this.setFilter("shiny", cx))))))
          // Priority Error Banner
          .when(Boolean(this.error), el => el.child(h_flex().flex_none().px(10).py(5).gap(8).items_center().rounded(5)
            .bg("#3d121d").border_1().border_color(C.ledRed).tooltip(this.error)
            .child(div().flex_1().min_w(0).truncate().text_size(11.5).font_semibold().text_color("#ffb9b1").child(this.error))))
          // Filter status bar
          .when(filtered && !this.error, el => el.child(h_flex().h(15).flex_none().items_center().justify_between().text_size(11).text_color(C.muted)
            .child(div().truncate().child(statusHint))
            .child(div().flex_none().font_semibold().text_color(C.lcd).child(`${matches.length} shown`))))
          // Specimen Grid
          .child(v_flex().id("collection-grid").flex_1().min_h(0).gap(6).pr(2)
            .overflow_y_scrollbar()
            .children(rows)
            .when(matches.length === 0, el => el.child(v_flex().flex_1().items_center()
              .justify_center().gap(8).py(30)
              .child(image(`${ART}/pokeball.svg`).size(34).opacity(0.7))
              .child(div().font_family(PIXEL).text_size(16).text_color(allCompleteMissing ? C.gold : C.cream)
                .child(allCompleteMissing ? (this.shinyDex ? "SHINY POKEDEX COMPLETE!" : "KANTO POKEDEX COMPLETE!") : noShinies ? "NO SHINY FORMS YET"
                  : (this.filterMode === "caught" || this.picking) && caughtCount === 0 ? "NO CATCHES YET" : "NO POKEMON FOUND"))
              .child(div().text_size(12).text_color(C.muted)
                .child(allCompleteMissing ? "All 151 forms are registered in this Pokedex." : noShinies
                  ? "Catch a shiny Pokemon to register it here." : "Search by name, #001\u2013151, or type (e.g. fire, water, psychic)."))
              .when(!this.picking || Boolean(this.query.trim()), el => el.child(
                this.button("collection-reset-filter", this.picking ? "CLEAR SEARCH" : "SHOW ALL 151", null,
                  (_event, cx) => {
                    this.query = "";
                    this.input.set_value("");
                    this.error = "";
                    if (!this.picking) this.filterMode = "all";
                    this.syncPick();
                    cx.notify();
                  }))))))));
  }
}
