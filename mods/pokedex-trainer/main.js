import { View, div, image, svg } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { shared, props, closeOverlay, openOverlay } from "herdr";
import { call, shareOnX, questsNow, streakNow, weekNow, gymNow } from "./server.js";
import { game, BADGES, MEDALS, GYMS, ITEMS, CAUGHT, GIFTS, STARTERS, DAYCARE, PARTY_MAX, TIERS, TUTORIAL, STREAK_NEED, progress, partyOf, itemsFor, trainerLevel, nameOf } from "./game.js";

// Kanto MK-I Official Trainer License palette
const C = {
  crimson: "#c41e3a",
  crimsonDark: "#7a0e22",
  crimsonDeep: "#4d0815",
  crimsonHi: "#e8475f",
  bezelHi: "#f8f4ea",
  bezelShade: "#b5ae9e",
  key: "#252a30",
  keyHi: "#3b424b",
  keyEdge: "#14171b",
  screenDeep: "#0e1a15",
  screen: "#13221c",
  panel: "#192e25",
  raised: "#223d31",
  line: "#2b4d3e",
  lcd: "#d6ecb6",
  lcdHi: "#eaf7d5",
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
const TIER_COLOR = ["#d99455", "#cfd9d2", C.gold];
const STARTER_META = {
  1: { type: "GRASS", accent: "#4ce68a", bg: "#132c20" },
  4: { type: "FIRE", accent: "#ff6b4a", bg: "#2e1918" },
  7: { type: "WATER", accent: "#2cc8ff", bg: "#122733" },
};
const PIXEL = "PxPlus IBM VGA 8x16";
const ART = "mods/pokedex-console/art";

export default class PokedexTrainer extends View {
  init(_props, cx) {
    this.handle = cx.focus_handle();
    this.handle.focus();
    this.message = "";
    call("seen", "trainer").catch(() => {});
  }

  share(cx) {
    this.message = "Opening X...";
    cx.spawn(async (cx) => {
      try { this.message = await shareOnX(); } catch (error) { this.message = `Share failed: ${error.message}`; }
      cx.notify();
    });
  }

  act(cx, action, ...args) {
    this.message = "";
    cx.spawn(async (cx) => {
      try { await call(action, ...args); } catch (error) { this.message = error.message; }
      cx.notify();
    });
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

  section(label, right) {
    return h_flex().flex_none().pt(4).gap(6).items_center()
      .child(div().size(5).rounded(3).bg(C.cyan).flex_none())
      .child(div().flex_none().font_family(PIXEL).text_size(12).text_color(C.lcd).child(label))
      .child(div().flex_1().h(1).bg(C.line))
      .when(Boolean(right), el => el.child(right));
  }

  link(id, label, tip, onClick) {
    return div().id(id).h(20).px(7).flex_none().flex().items_center().rounded(4)
      .bg(C.panel).border_1().border_color(C.line).text_size(10.5).font_semibold().text_color(C.muted)
      .cursor_pointer().tooltip(tip).hover(el => el.bg(C.raised).border_color(C.cyan).text_color(C.cream)).on_click(onClick).child(label);
  }

  button(id, label, tip, onClick) {
    return div().id(id).h(26).px(11).flex_none().flex().items_center().rounded(5)
      .bg(C.lcd).border_1().border_color(C.crimsonDeep).border_b(2).text_color(C.ink)
      .text_size(11.5).font_semibold().cursor_pointer().tooltip(tip)
      .hover(el => el.bg(C.cyan).text_color(C.ink)).on_click(onClick).child(label);
  }

  bar(into, h = 5, fill = C.cyan) {
    const pct = Math.max(0, Math.min(100, Math.round(into * 100)));
    return div().h(h).w_full().flex().items_center().rounded(3).bg(C.screenDeep).overflow_hidden()
      .child(div().h(h).rounded(3).bg(fill).w(`${pct}%`));
  }

  fact(label, value, note, accent = C.cream) {
    return v_flex().min_w(0).px(10).py(6).gap(1).rounded(5).bg(C.screen).border_1().border_color(C.line + "99")
      .child(div().text_size(9.5).font_semibold().text_color(C.muted).child(label.toUpperCase()))
      .child(h_flex().min_w(0).gap(4).items_end()
        .child(div().flex_none().font_family(PIXEL).text_size(15).line_height("15px").text_color(accent).child(String(value)))
        .when(Boolean(note), el => el.child(div().min_w(0).truncate().text_size(9.5).text_color(C.muted).child(note))));
  }

  identity(g, party, caught) {
    const tr = trainerLevel(g), lo = 40 * tr ** 2, hi = 40 * (tr + 1) ** 2;
    const enc = g.encounters, lead = party[0];
    const freezes = g.streak.freezes ?? 0, streak = streakNow(g);
    const frozen = freezes ? ` \u00b7 ${freezes} freeze${freezes > 1 ? "s" : ""}` : "";
    const facts = [
      this.fact("Caught", `${caught.length}/151`, g.shiny.length ? `${g.shiny.length} shiny` : null, C.lcd),
      this.fact("Tasks", g.tasks, g.subtasks ? `+${g.subtasks} sub` : null, C.cyan),
      streak
        ? this.fact("Streak", `${streak}d`, `best ${g.streak.best}${frozen}`, C.ledAmber)
        : this.fact("Streak", `${weekNow(g)}/${STREAK_NEED}`, `wk \u00b7 best ${g.streak.best}${frozen}`, C.ledAmber),
      this.fact("Wild", `${enc.caught}/${enc.seen}`, enc.fled ? `${enc.fled} fled` : null, C.ledGreen),
    ];
    return h_flex().flex_none().flex_wrap().p(10).gap_x(16).gap_y(8).items_center().rounded(7)
      .bg(C.panel).border_1().border_color(C.line)
      .child(h_flex().flex_none().gap(10).items_center()
        .child(div().relative().size(52).flex_none().rounded(7).bg(C.screen).border_1().border_color(lead ? C.gold + "99" : C.line)
          .flex().items_center().justify_center().overflow_hidden()
          .child(image(`${ART}/pokeball-watermark-light.svg`).absolute().size(42).opacity(0.9))
          .child(lead ? image(`mods/pokedex-agents/pokemon/${lead.id}.png`).size(50).flex_none() : image(`${ART}/pokeball.svg`).size(24).flex_none()))
        .child(v_flex().w(164).flex_none().gap(4)
          .child(h_flex().items_center().gap(6)
            .child(div().font_family(PIXEL).text_size(19).line_height("19px").text_color(C.cream).child(`TRAINER LV ${tr}`)))
          .child(this.bar(Math.min(1, (g.lifetime - lo) / (hi - lo)), 6, C.lcd))
          .child(div().text_size(10).text_color(C.muted).child(`${g.lifetime} / ${hi} XP`))))
      .child(h_flex().flex_grow(1).flex_basis(380).min_w(0).flex_wrap().gap(8)
        .children(facts.map(f => div().flex_grow(1).flex_basis(88).min_w(0).child(f))));
  }

  pick(id, tip, onClick) {
    const meta = STARTER_META[id];
    return v_flex().id(`pick-${id}`).relative().flex_1().min_w(0).overflow_hidden().rounded(7)
      .bg(meta?.bg ?? C.raised).border_1().border_color(meta ? meta.accent + "66" : C.line)
      .cursor_pointer().tooltip(tip)
      .hover(el => el.bg(C.raised).border_color(meta?.accent ?? C.cyan))
      .on_click(onClick)
      .child(div().h(3).w_full().bg(meta?.accent ?? C.cyan))
      .child(v_flex().p(8).gap(2).items_center()
        .child(div().relative().size(60).flex().items_center().justify_center()
          .child(image(`${ART}/pokeball-watermark-light.svg`).absolute().size(46).opacity(0.9))
          .child(image(`mods/pokedex-agents/pokemon/${id}.png`).size(60).flex_none()))
        .child(div().font_family(PIXEL).text_size(14).text_color(C.cream).child(nameOf(id).toUpperCase()))
        .when(Boolean(meta), el => el.child(div().px(6).py(1).rounded(3).bg(C.screenDeep)
          .font_family(PIXEL).text_size(10).line_height("10px").text_color(meta.accent).child(`#${String(id).padStart(3, "0")} \u00b7 ${meta.type}`))));
  }

  panel(id, title, text, ...children) {
    return v_flex().id(id).flex_none().overflow_hidden().rounded(7)
      .bg(C.panel).border_1().border_color(C.line)
      .child(div().h(2.5).w_full().bg(C.cyan))
      .child(v_flex().p(10).gap(6)
        .child(h_flex().gap(8).items_center()
          .child(div().font_family(PIXEL).text_size(14).text_color(C.cyan).child(title))
          .when(Boolean(text), el => el.child(div().flex_1().min_w(0).truncate().text_size(11.5).text_color(C.muted).child(text))))
        .children(children));
  }

  explainer() {
    const steps = [
      "One party for everything: XP goes to your lead across all projects; the rest get 25% at Day Care.",
      "Projects keep their Pokemon as mascots. Click a card's Pokemon to swap it.",
      "Trainer level grows with lifetime XP; gifts unlock at Lv 5, 10, 15, 20 and 30.",
    ];
    return this.panel("trainer-phase2", "NEW POKEDEX", null,
      ...steps.map((s, i) => h_flex().gap(8).items_start().text_size(11.5)
        .child(div().flex_none().px(5).rounded(3).bg(C.screen).font_family(PIXEL).text_size(12).text_color(C.lcd).child(`${i + 1}`))
        .child(div().flex_1().min_w(0).child(s))),
      h_flex().child(div().flex_1()).child(this.button("trainer-phase2-ok", "Got it", "Don't show this again",
        (_e, cx) => { this.act(cx, "seen", "phase2"); cx.notify(); })));
  }

  // Compact 2-column checklist so Oak never pushes Quests/Badges off the bottom of the dialog
  oak(g) {
    return this.panel("trainer-oak", `PROFESSOR OAK \u00b7 ${g.tutorial.length}/${TUTORIAL.length}`,
      "Finish all 5 steps for 5 Poke Balls and your Pokedex.",
      h_flex().flex_wrap().gap_x(12).gap_y(4)
        .children(TUTORIAL.map(t => {
          const ok = g.tutorial.includes(t.id);
          return h_flex().flex_grow(1).flex_basis(260).min_w(0).px(7).py(3).gap(7).items_center().rounded(4)
            .bg(C.screen).border_1().border_color(ok ? C.ledGreen + "44" : C.line + "66").text_size(11.5)
            .child(div().flex_none().size(14).rounded(3).bg(ok ? C.ledGreen : C.panel).flex().items_center().justify_center()
              .font_family(PIXEL).text_size(11).text_color(ok ? C.ink : C.muted).child(ok ? "\u2713" : "\u00b7"))
            .child(div().flex_1().min_w(0).truncate().text_color(ok ? C.muted : C.cream).child(t.goal));
        })));
  }

  starter(g) {
    return this.panel("trainer-starter", "CHOOSE YOUR STARTER",
      `Leads your party and earns all agent XP.${g.bank ? ` (${g.bank} XP banked!)` : ""}`,
      h_flex().gap(10).children(STARTERS.map(id => this.pick(id, `Choose ${nameOf(id)}`,
        (_e, cx) => { this.act(cx, "chooseStarter", id); cx.notify(); }))));
  }

  gift(tr) {
    const ids = GIFTS.find(x => x.tr === tr)?.ids ?? [];
    return this.panel(`trainer-gift-${tr}`, `TRAINER LV ${tr} GIFT`, "Choose one to join your Pokedex.",
      h_flex().gap(10).children(ids.map(id => this.pick(id, `Take ${nameOf(id)}`,
        (_e, cx) => { this.act(cx, "claimGift", tr, id); cx.notify(); }))));
  }

  quest(q) {
    const tierCol = q.tier ? TIER_COLOR[q.tier - 1] : C.dim;
    return h_flex().id(`quest-${q.id}`).h(28).px(8).gap(8).items_center().rounded(5)
      .bg(C.panel).border_1().border_color(q.done ? C.gold + "66" : C.line + "99").text_size(11.5)
      .child(div().flex_none().px(5).py(1).rounded(3).bg(C.screen).font_family(PIXEL).text_size(10).line_height("10px")
        .text_color(q.weekly ? C.cyan : C.muted).child(q.weekly ? "WEEK" : "DAY"))
      .child(div().flex_none().w(44).text_size(10.5).font_bold().text_color(tierCol)
        .child(q.tier ? TIERS[q.tier - 1] : "\u2014"))
      .child(div().flex_1().min_w(0).truncate().text_color(q.done ? C.muted : C.cream).child(q.goal))
      .when(!q.done, el => el.child(div().id(`quest-reward-${q.id}`).min_w(0).max_w(130).truncate().text_size(10).text_color(C.muted)
        .tooltip(`Next tier pays ${q.reward}`).child(q.reward)))
      .child(div().flex_none().px(6).py(1).rounded(3).bg(C.screen).whitespace_nowrap().text_size(11).font_semibold()
        .text_color(q.done ? C.gold : C.lcd).child(`${q.n}/${q.need}`))
      .when(q.rerollable, el => el.child(this.link(`reroll-${q.id}`, "Reroll", "Swap it for another quest (once a day)",
        (_e, cx) => { this.act(cx, "rerollQuest", q.id); cx.notify(); })));
  }

  member(m, i, g) {
    const { into } = progress(m.xp);
    const stones = itemsFor(m.id, g).filter(x => x.have > 0);
    const isLead = i === 0;
    return v_flex().id(`party-${m.id}`).flex_1().min_w(0).overflow_hidden().rounded(6)
      .bg(isLead ? C.raised : C.panel).border_1().border_color(isLead ? C.gold + "88" : C.line)
      .when(isLead, el => el.child(div().h(2).w_full().bg(C.gold)))
      .child(h_flex().h(48).px(6).gap(8).items_center()
        .child(div().size(38).flex_none().rounded(5).bg(C.screen).flex().items_center().justify_center()
          .child(image(`mods/pokedex-agents/pokemon/${m.id}.png`).size(38).flex_none()))
        .child(v_flex().flex_1().min_w(0).gap(3)
          .child(h_flex().min_w(0).gap(5).items_center()
            .child(div().min_w(0).truncate().font_semibold().text_size(12).child(nameOf(m.id)))
            .when(g.shiny.includes(m.id), el => el.child(div().flex_none().text_size(11).text_color(C.gold).child("\u2726")))
            .child(div().flex_1())
            .child(div().flex_none().px(4).rounded(3).bg(C.screen).font_family(PIXEL).text_size(11).text_color(C.lcd).child(`Lv${m.level}`)))
          .child(this.bar(into, 4, isLead ? C.gold : C.lcd))
          .child(h_flex().gap(5).items_center()
            .child(div().flex_1().min_w(0).truncate().text_size(9.5).font_semibold().text_color(isLead ? C.gold : C.muted)
              .child(isLead ? "LEAD" : `DAY CARE ${Math.round(DAYCARE * 100)}%`))
            .children(stones.map(({ item, to, have }) => div().id(`use-${m.id}-${item}`).h(16).px(4).flex_none().flex().items_center().gap(3)
              .rounded(3).bg(C.screen).border_1().border_color(C.line).text_size(9.5).text_color(C.cream).cursor_pointer().hover(el => el.border_color(C.cyan))
              .tooltip(`Use a ${ITEMS[item].name} (${have} in the bag): ${nameOf(m.id)} evolves into ${nameOf(to)}`)
              .on_click((_e, cx) => { this.act(cx, "useItem", m.id, item); cx.notify(); })
              .child(div().size(6).rounded(3).bg(ITEMS[item].color)).child(`\u2192 ${nameOf(to)}`)))
            .when(!isLead, el => el.child(div().id(`lead-${m.id}`).h(16).px(5).flex_none().flex().items_center().rounded(3)
              .bg(C.screen).text_size(9.5).text_color(C.muted).cursor_pointer().hover(el => el.bg(C.lcd).text_color(C.ink))
              .tooltip(`Make ${nameOf(m.id)} your lead`).on_click((_e, cx) => { this.act(cx, "setLead", m.id); cx.notify(); }).child("Lead"))))));
  }

  partyRows(party, g) {
    const rows = [];
    for (let i = 0; i < party.length; i += 2) {
      rows.push(h_flex().flex_none().gap(6)
        .child(this.member(party[i], i, g))
        .child(party[i + 1] ? this.member(party[i + 1], i + 1, g) : div().flex_1()));
    }
    return rows;
  }

  option(o, i) {
    const into = Math.min(...o.parts.map(p => p.n / p.need));
    return h_flex().id(`gym-option-${i}`).h(24).px(8).gap(8).items_center().rounded(4).bg(C.screen).text_size(11.5)
      .child(div().flex_none().w(18).font_family(PIXEL).text_size(10).text_color(C.cyan).child(i ? "OR" : ""))
      .child(div().flex_1().min_w(0).truncate().text_color(o.done ? C.muted : C.cream).child(o.goal.charAt(0).toUpperCase() + o.goal.slice(1)))
      .child(div().w(58).flex_none().child(this.bar(into, 4, o.done ? C.gold : C.lcd)))
      .child(div().flex_none().w(56).text_size(11).font_semibold().text_color(o.done ? C.gold : C.cream)
        .child(o.parts.map(p => `${p.n}/${p.need}`).join(" + ")));
  }

  gym(v) {
    const head = (title, note) => h_flex().gap(8).items_center()
      .child(div().flex_1().min_w(0).truncate().font_family(PIXEL).text_size(13).text_color(C.cream).child(title))
      .when(Boolean(note), el => el.child(div().min_w(0).truncate().text_size(10).text_color(C.muted).child(note)));
    const box = () => v_flex().id("trainer-gym").flex_none().p(8).gap(5).rounded(6).bg(C.panel).border_1().border_color(C.line);
    if (v.gym) {
      const x = v.gym;
      return box()
        .child(h_flex().gap(8).items_center()
          .child(div().size(26).flex_none().rounded(5).bg(C.screen).flex().items_center().justify_center()
            .child(image(`mods/pokedex-trainer/badges/${x.id}.png`).size(20).flex_none().opacity(0.45)))
          .child(div().flex_1().child(head(`${x.leader.toUpperCase()} \u00b7 ${x.name.toUpperCase()} BADGE`,
            `Gym ${x.index + 1}/${GYMS.length}${x.head ? " \u00b7 Classic head start" : ""}`))))
        .children(x.options.map((o, i) => this.option(o, i)));
    }
    if (v.league) {
      const x = v.league;
      return box()
        .child(head(`ELITE FOUR ${x.index + 1}/4 \u00b7 ${x.leader.toUpperCase()}`, x.waiting ? "From next Monday" : "This week only"))
        .children(x.options.map((o, i) => this.option(o, i)));
    }
    if (!v.fame) return null;
    return box()
      .child(head("HALL OF FAME", `Champion since ${new Date(v.fame.at).toLocaleDateString()}`))
      .child(h_flex().gap(6).children(v.fame.party.map(m => v_flex().id(`fame-${m.id}`).flex_none().items_center()
        .tooltip(`${nameOf(m.id)} Lv${m.level}${m.shiny ? " (shiny)" : ""}`)
        .child(image(`mods/pokedex-agents/pokemon/${m.id}.png`).size(38))
        .child(div().text_size(10).text_color(m.shiny ? C.gold : C.muted).child(`Lv${m.level}`)))));
  }

  medals(g) {
    const chip = (id, color, label, tip) => h_flex().id(id).flex_none().px(7).py(3).gap(5).items_center().rounded(4)
      .bg(C.screen).border_1().border_color(C.line).text_size(10.5).tooltip(tip)
      .child(div().size(7).rounded(4).bg(color)).child(label);
    const classic = BADGES.filter(b => g.classic.includes(b.id));
    return h_flex().flex_none().px(8).py(6).gap(6).flex_wrap().rounded(6).bg(C.panel).border_1().border_color(C.line)
      .children([
        ...MEDALS.filter(m => g.medals.includes(m.id)).map(m => chip(`medal-${m.id}`, m.color, m.name, m.goal)),
        ...classic.map(b => chip(`classic-${b.id}`, b.color, `Classic ${b.name}`, "A badge from before the gyms: it gave its gym a head start")),
      ]);
  }

  badge(b, earned) {
    return v_flex().id(`badge-${b.id}`).flex_1().min_w(0).gap(3).items_center().tooltip(`${b.name} Badge \u00b7 ${b.goal}`)
      .child(div().size(32).flex_none().rounded(16).bg(earned ? C.raised : C.screenDeep)
        .border_1().border_color(earned ? C.gold + "aa" : C.line + "88")
        .flex().items_center().justify_center()
        .child((b.rank
          ? div().size(22).flex_none().rounded(11).bg(b.color).flex().items_center().justify_center()
            .font_family(PIXEL).text_size(11).text_color(C.ink).child(b.name[0])
          : image(`mods/pokedex-trainer/badges/${b.id}.png`).size(22).flex_none())
          .when(!earned, el => el.opacity(0.22))))
      .child(div().max_w_full().truncate().text_size(9).text_color(earned ? C.cream : C.dim).child(b.name));
  }

  bag(g) {
    const item = (id, color, label, tip) => h_flex().id(id).flex_none().px(7).py(3).gap(5).items_center().rounded(4)
      .bg(C.screen).border_1().border_color(C.line).text_size(11)
      .when(Boolean(tip), el => el.tooltip(tip))
      .child(div().size(7).rounded(4).bg(color)).child(label);
    const items = [
      ...(g.money > 0 ? [item("bag-money", C.gold, `${g.money} PokeDollars`, "From Gold quests. The Poke Mart opens later.")] : []),
      ...(g.rested > 0 ? [item("bag-rested", C.cyan, `Rested: next ${g.rested} XP x2`, "Days away build it: XP counts double until it's spent.")] : []),
      ...Object.entries(ITEMS).filter(([k]) => g.bag[k] > 0).map(([k, it]) => item(`bag-${k}`, it.color, `${it.name} \u00d7${g.bag[k]}`)),
    ];
    return h_flex().flex_none().px(8).py(7).gap(6).flex_wrap().rounded(6).bg(C.panel).border_1().border_color(C.line)
      .when(!items.length, el => el.child(div().text_size(11.5).text_color(C.muted).child("Empty. Long tasks, active days and quests fill it.")))
      .children(items);
  }

  render() {
    const g = game();
    const caught = shared(CAUGHT) ?? [];
    const party = partyOf(g);
    const overlay = props()?.overlay;
    const v = gymNow(g);
    const gymView = v.gym || v.league || v.fame ? v : null;
    return v_flex().id("pokedex-trainer").size_full().overflow_hidden()
      .bg(C.screenDeep).border(3).border_color(C.crimson).rounded(10)
      .text_color(C.cream).font_family("Geist")
      .track_focus(this.handle)
      .on_key_down((e, cx) => {
        if (e.keystroke !== "s") return;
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
          .child(div().flex_1().min_w(0).truncate().font_family(PIXEL).text_size(20).text_color(C.cream).child("KANTO TRAINER LICENSE"))
          .when(Boolean(this.message), el => el.child(div().flex_none().text_size(11).text_color(C.creamSoft).child(this.message)))
          .child(this.button("trainer-share", "Share on X", "Post your progress on X (S)", (_e, cx) => { this.share(cx); cx.notify(); }))
          .when(Boolean(overlay), el => el.child(div().id("trainer-close").size(26).flex().items_center().justify_center()
            .rounded(5).bg(C.key).border_1().border_color(C.keyEdge).cursor_pointer()
            .hover(el => el.bg(C.ledRed).border_color(C.crimsonDeep))
            .on_click(() => closeOverlay(overlay))
            .child(svg("mods/pane/close.svg").size(12).text_color(C.cream))))))
      // Recessed tactical screen body
      .child(v_flex().id("trainer-body").flex_1().min_h(0).p(12).gap(8).overflow_y_scrollbar()
        .when(g.lifetime > 0 && !g.seen.includes("phase2"), el => el.child(this.explainer()))
        .when(Array.isArray(g.tutorial), el => el.child(this.oak(g)))
        .when(party.length === 0, el => el.child(this.starter(g)))
        .children(g.gifts.pending.map(t => this.gift(t)))
        .child(this.identity(g, party, caught))
        .child(h_flex().flex_none().flex_wrap().gap_x(14).gap_y(8).items_start()
          .child(v_flex().flex_grow(1).flex_basis(430).min_w(0).gap(6)
            .child(this.section("QUESTS"))
            .child(v_flex().flex_none().gap(4).children(questsNow(g).map(q => this.quest(q))))
            .when(Boolean(gymView), el => el.child(this.section(gymView.gym ? "GYM CHALLENGE" : gymView.league ? "ELITE FOUR" : "HALL OF FAME")).child(this.gym(gymView)))
            .child(this.section("ITEM BAG"))
            .child(this.bag(g)))
          .child(v_flex().flex_grow(1).flex_basis(430).min_w(0).gap(6)
            .when(party.length > 0, el => el
              .child(this.section(`PARTY \u00b7 ${party.length}/${PARTY_MAX}`, this.link("trainer-party-edit", "Change party",
                "Add catches to your party or take them out",
                () => openOverlay({ mod: "pokedex-collection", kind: "dialog", width: 820, height: 680, props: { party: true } }))))
              .child(v_flex().flex_none().gap(6).children(this.partyRows(party, g))))
            .child(this.section("KANTO BADGE CASE"))
            .child(h_flex().flex_none().px(6).py(8).rounded(6).bg(C.panel).border_1().border_color(C.line)
              .children(BADGES.map(b => this.badge(b, g.badges.includes(b.id)))))
            .when(g.medals.length + g.classic.length > 0, el => el.child(this.medals(g)))
            .child(this.section("RECENT CATCHES"))
            .child(h_flex().flex_none().px(8).py(6).gap(6).items_center().overflow_hidden().rounded(6).bg(C.panel).border_1().border_color(C.line)
              .when(g.recent.length === 0, el => el.child(div().py(6).text_size(11.5).text_color(C.muted).child("Nothing caught yet.")))
              .children(g.recent.map(({ id }) => v_flex().id(`recent-${id}`).size(40).flex_none().items_center().justify_center()
                .rounded(5).bg(C.screen).border_1().border_color(g.shiny.includes(id) ? C.gold : C.line)
                .tooltip(`#${String(id).padStart(3, "0")} ${nameOf(id)}${g.shiny.includes(id) ? " (shiny)" : ""}`)
                .child(image(`mods/pokedex-agents/pokemon/${id}.png`).size(34))))))));
  }
}
