"use strict";
// The editor-side hiding of task date fields, checked against the REAL
// CodeMirror 6 that ships inside Obsidian (1.14.5 when this was written): the
// decoration classes are sliced out of obsidian.asar's app.js and evaluated as
// is — no mock for Decoration / RangeSet. Only ViewPlugin.fromClass is stubbed
// (it only constructs the per-editor value object).
//
// app.js is unpacked from the installed Obsidian into tests/.asar/ on first
// use; where there is none, this file is skipped. An Obsidian update that
// renames the anchors of the slice makes it fail loudly instead.
//
// Why: bnTaskDateEditorExtension built its decorations with
// Decoration.replace(from, to). In CM6 that is Decoration.replace(SPEC): the
// two numbers made a range-less object, Decoration.set(out, true) threw, and
// the builder's own catch returned an empty set — on every update, ever
// since the feature was written. The spec form is
// Decoration.replace({}).range(from, to), which is how Obsidian core does it.
const fs = require("fs");
const h = require("./harness");
const { unpackAppJs } = require("./asar-extract");

function loadRealCm6() {
  let src;
  try {
    src = fs.readFileSync(unpackAppJs(h.ASAR_APP_JS), "utf8");
  } catch (e) {
    return { error: e.message };
  }
  const a = src.indexOf(
    "var rt=function(){function e(){}return e.prototype.eq=function(e){return this==e}"
  );
  const b = src.indexOf("function cn(e,t,n,i){", a);
  if (a < 0 || b < 0) throw new Error("CM6 decoration region not found in " + h.ASAR_APP_JS);
  const region = src.slice(a, b);
  // the two helpers the region takes from the surrounding bundle (tsc output)
  const f = (e, t) => {
    if (Object.setPrototypeOf) Object.setPrototypeOf(e, t);
    else e.__proto__ = t;
  };
  const v = function (e, t) {
    if (typeof t !== "function" && t !== null)
      throw new TypeError("Class extends value " + String(t) + " is not a constructor or null");
    function n() {
      this.constructor = e;
    }
    f(e, t);
    e.prototype = t === null ? Object.create(t) : ((n.prototype = t.prototype), new n());
  };
  const ne = { TrackDel: 0, TrackBefore: 1, TrackAfter: 2 };
  const factory = new Function("v", "f", "ne", region + "\n;return { Decoration: rn, RangeSet: ct };");
  return factory(v, f, ne);
}

const real = loadRealCm6();
if (real.error) {
  h.out("SKIPPED test-cm6-deco: Obsidian's app.js is not available (" + real.error + ")");
  process.exit(0);
}
const cm6 = {
  Decoration: real.Decoration,
  ViewPlugin: {
    fromClass(Ctor) {
      return { create(view) { return new Ctor(view); } };
    },
  },
};
const { bindings } = h.loadBindings(cm6);

const LINES = [
  "- [ ] 买牛奶 📅 2026-12-20 ➕ 2026-12-01 ✅ 2026-12-03",
  "普通一行,没有任务",
  "  - [x] 已办的事 🛫 2026-11-30 ⏳ 2026-12-01 📅 2026-12-25 ➕ 2026-11-20 ✅ 2026-12-02 🔺",
  "- [ ] 没有任何日期字段",
];
function makeView(cursor) {
  const starts = [];
  let pos = 0;
  for (const l of LINES) {
    starts.push(pos);
    pos += l.length + 1;
  }
  return {
    state: {
      doc: {
        length: pos,
        lineAt(p) {
          let i = 0;
          while (i < LINES.length - 1 && p >= starts[i] + LINES[i].length + 1) i++;
          return { from: starts[i], to: starts[i] + LINES[i].length, text: LINES[i], number: i + 1 };
        },
      },
      selection: { ranges: cursor ? [{ from: cursor, to: cursor }] : [] },
    },
    viewport: [{ from: 0, to: pos }],
  };
}
const rangesOf = (holder) => {
  const out = [];
  holder.decorations.between(0, 1e9, (from, to, value) => out.push([from, to, value.isReplace === true]));
  return out;
};
const expectedFor = (skipLine) => {
  const out = [];
  let from = 0;
  LINES.forEach((text, i) => {
    if (i !== skipLine) for (const r of bindings.taskDateHideRanges(text)) out.push([from + r.from, from + r.to, true]);
    from += text.length + 1;
  });
  return out;
};

async function main() {
  h.out("CM6 region: " + real.Decoration.name + " / " + Object.keys(real).join(","));

  await (async () => {
    h.out("• G1 the old form really throws inside Obsidian's CM6 (documents the bug)");
    let thrown = null;
    try {
      real.Decoration.set([real.Decoration.replace(5, 9)], true);
    } catch (e) {
      thrown = e;
    }
    h.ok(thrown instanceof TypeError, "Decoration.replace(from, to) → Decoration.set throws: " + (thrown && thrown.message));
  })();

  await (async () => {
    h.out("• G2 the spec form (.range) is what the bundled CM6 expects");
    const d = real.Decoration.replace({}).range(5, 9);
    const set = real.Decoration.set([d], true);
    const got = [];
    set.between(0, 1e9, (from, to, v) => got.push([from, to, v.isReplace]));
    h.eq(got, [[5, 9, true]], "one replace range [5, 9]");
  })();

  const plugin = { alive: true, settings: { enableTasks: true, showTaskDates: false } };
  const ext = bindings.bnTaskDateEditorExtension(plugin);
  h.ok(ext && typeof ext.create === "function", "the extension is built (not the [] fallback)");

  await (async () => {
    h.out("• G3 the plugin's builder now produces replace ranges for the hidden stamps");
    h.clearLogs();
    const holder = ext.create(makeView(null));
    const got = rangesOf(holder);
    h.eq(got, expectedFor(-1), "ranges = taskDateHideRanges of every task line in the viewport");
    h.eq(got.length, 3, "two task lines carry hidden stamps (line 3's are split by its visible due date)");
    h.ok(got.every((r) => r[2] === true), "all of them are replace decorations");
    h.eq(h.logs.error.length, 0, "nothing thrown inside the builder");
  })();

  await (async () => {
    h.out("• G4 exactly the bookkeeping stamps are hidden; due date and priority stay visible");
    const holder = ext.create(makeView(null));
    const got = rangesOf(holder);
    const line0 = LINES[0];
    h.eq(line0.slice(got[0][0], got[0][1]), " ➕ 2026-12-01 ✅ 2026-12-03", "line 1 hides the created/done stamps (with the space before them)");
    const from2 = LINES[0].length + 1 + LINES[1].length + 1;
    const l2 = LINES[2];
    h.eq(l2.slice(got[1][0] - from2, got[1][1] - from2), " 🛫 2026-11-30 ⏳ 2026-12-01", "line 3, group 1: start + scheduled");
    h.eq(l2.slice(got[2][0] - from2, got[2][1] - from2), " ➕ 2026-11-20 ✅ 2026-12-02", "line 3, group 2: created + done");
    const hidden = got.map((r) => ("\n" + LINES.join("\n")).slice(r[0], r[1])).join("");
    h.ok(!hidden.includes("📅") && !hidden.includes("🔺"), "the due date and the priority are not hidden");
    h.eq(l2.slice(got[1][1] - from2, got[2][0] - from2), " 📅 2026-12-25", "the due date sits untouched between the two groups");
  })();

  await (async () => {
    h.out("• G5 the line under the cursor shows its full text");
    const holder = ext.create(makeView(LINES[0].length - 2));
    h.eq(rangesOf(holder), expectedFor(0), "line 1 is left alone, the other task line is decorated");
  })();

  await (async () => {
    h.out("• G6 switches: off / tasks disabled / plugin unloaded → no decorations");
    plugin.settings.showTaskDates = true;
    h.eq(rangesOf(ext.create(makeView(null))), [], "showTaskDates on → nothing hidden");
    plugin.settings.showTaskDates = false;
    plugin.settings.enableTasks = false;
    h.eq(rangesOf(ext.create(makeView(null))), [], "tasks off → nothing");
    plugin.settings.enableTasks = true;
    plugin.alive = false;
    h.eq(rangesOf(ext.create(makeView(null))), [], "plugin not alive → nothing");
    plugin.alive = true;
  })();

  await (async () => {
    h.out("• G7 the value object rebuilds on update (the bundled ViewPlugin calls value.update)");
    const view = makeView(null);
    const holder = ext.create(view);
    h.eq(typeof holder.update, "function", "Holder.prototype.update exists");
    plugin.settings.showTaskDates = true;
    holder.update({ view });
    h.eq(rangesOf(holder), [], "update → decorations dropped");
    plugin.settings.showTaskDates = false;
    holder.update({ view });
    h.eq(rangesOf(holder), expectedFor(-1), "update → decorations back");
    h.eq(typeof holder.destroy, "function", "Holder.prototype.destroy exists");
  })();

  return h.finish("test-cm6-deco");
}

main().catch((e) => {
  h.out("TEST CRASH: " + (e && e.stack ? e.stack : e));
  process.exit(2);
});
