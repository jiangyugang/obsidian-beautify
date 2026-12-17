"use strict";
// Everything else the self-check fixed, plus regressions for the pure
// helpers and a lossless-serialization check on a big config note: one
// generated here, and a real one too when BEAUTIFY_LIVE_NOTE names it.
const fs = require("fs");
const h = require("./harness");
const { CONFIG_NOTE } = h;

// A real Beautify.md is private — it lists a vault's files — so none is part
// of the repository. Point BEAUTIFY_LIVE_NOTE at a copy outside the vault to
// run H5/H6 on it as well.
const LIVE_NOTE = process.env.BEAUTIFY_LIVE_NOTE || "";

const T0 = {
  order: true,
  children: [
    { 笔记: { icon: "🏢", order: true, children: [{ "a.md": { icon: "📕" } }] } },
    { 项目: { icon: "💻", children: [{ "b.md": { icon: "📙" } }] } },
    { 归档: { icon: "🔧" } },
  ],
};
const N0 = {
  migratedFrom: [],
  branchNote: { language: "zh", drafts: {} },
  orderEditor: { dragToReorder: true, showMoveActions: false, index: T0 },
  host: { showCounts: true, favorites: ["a.md"], iconsImported: true, hideImported: true },
};

// A stand-in for the index tree of a grown Beautify.md — about 2,500 nodes
// over four levels, an icon on most of them, a saved (shuffled) order on every
// other folder — so the save path is exercised on realistically shaped data.
// It follows the rules the plugin writes by: unordered folders list their
// children by name, and a file without an icon only appears where a saved
// order lists it (else nothing in the maps keeps it).
function makeBigTree() {
  let seed = 20261217;
  const rnd = (n) => ((seed = (Math.imul(seed, 1103515245) + 12345) >>> 0) % n);
  const shuffle = (arr) => {
    for (let j = arr.length - 1; j > 0; j--) {
      const k = rnd(j + 1);
      [arr[j], arr[k]] = [arr[k], arr[j]];
    }
    return arr;
  };
  const ICONS = ["📕", "📙", "📗", "📘", "📔", "📝", "📁", "🏢", "💻", "🔧", "🎨", "🧪", "📦", "🌟", "🧭"];
  const nameOf = (wrap) => Object.keys(wrap)[0];
  const byName = (a, b) => (nameOf(a) < nameOf(b) ? -1 : nameOf(a) > nameOf(b) ? 1 : 0);
  // children of a folder that does (ordered) or does not keep a saved order
  const grow = (depth, ordered) => {
    const children = [];
    const count = depth === 0 ? 120 : 4 + rnd(7);
    for (let i = 0; i < count; i++) {
      const attrs = {};
      if (rnd(6) > 0) attrs.icon = ICONS[rnd(ICONS.length)];
      const folder = depth < 3 && rnd(3) === 0;
      if (!folder) {
        if (attrs.icon || ordered) children.push({ ["笔记 " + i + ".md"]: attrs });
        continue;
      }
      const saved = rnd(2) === 0;
      if (saved) attrs.order = true;
      attrs.children = grow(depth + 1, saved);
      children.push({ ["文件夹 " + i]: attrs });
      if (saved) shuffle(attrs.children);
      else attrs.children.sort(byName);
    }
    return children;
  };
  return { order: true, children: shuffle(grow(0, true)) };
}

const { bindings, obsidian } = h.loadBindings(null);
const t = async (label, fn) => {
  h.out("• " + label);
  h.clearLogs();
  h.clearNotices();
  try {
    await fn();
  } catch (e) {
    h.ok(false, label + " — threw", e && e.stack ? e.stack.split("\n").slice(0, 4).join(" | ") : e);
  }
};
const bare = () => {
  const env = h.makeEnv();
  const p = h.makePlugin(bindings, env, obsidian);
  p.alive = true;
  p.__bare = true;
  return { env, v: env.app.vault, p };
};

async function main() {
  // ------------------------------------------------------------ tasks
  await t("H1 a renamed note keeps its tasks in the dashboard (no gap before the re-read)", async () => {
    const { v, p } = bare();
    p.settings.enableTasks = true;
    v.put("b.md", "- [ ] task ➕ 2026-01-01\n");
    p.__taskIndex.set("a.md", [{ line: 0, text: "old entry" }]);
    p.onTaskFileRenamed(v.getFileByPath("b.md"), "a.md");
    h.eq(p.__taskIndex.has("a.md"), false, "old path dropped");
    h.eq(p.__taskIndex.get("b.md"), [{ line: 0, text: "old entry" }], "the entry is carried over synchronously");
    await h.sleep(20);
    h.eq(p.__taskIndex.get("b.md")[0].createdDate, "2026-01-01", "then re-read from the note");
  });

  // the legacy "path<US>text" key: the text is what parseTaskLine() calls
  // `text` — the description after the checkbox, fields included
  const US = String.fromCharCode(1);
  await t("H2 legacy taskMeta: an entry whose note is not on this device yet is KEPT", async () => {
    const { v, p } = bare();
    const entry = { created: 1700000000000 };
    const gone = "gone.md" + US + "task A";
    p.settings.taskMeta = { [gone]: entry, ["here.md" + US + "buy milk"]: { created: 1700000000000 } };
    v.put("here.md", "- [ ] buy milk\n");
    await p.migrateLegacyTaskMeta();
    h.eq(Object.keys(p.settings.taskMeta), [gone], "only the entry whose note exists was consumed");
    h.eq(v.disk.get("here.md").data, "- [ ] buy milk ➕ 2023-11-14\n", "the migrated line");
    v.put("gone.md", "- [ ] task A\n"); // the sync delivers the note
    await p.migrateLegacyTaskMeta();
    h.eq(p.settings.taskMeta, {}, "…and consumed once its note arrived");
    h.eq(v.disk.get("gone.md").data, "- [ ] task A ➕ 2023-11-14\n", "with its date intact");
    await p.config.flush();
    await h.teardown(p);
  });

  await t("H2b legacy taskMeta: a line that could NOT be rewritten keeps its entry (its dates exist nowhere else)", async () => {
    const { v, p } = bare();
    const key = "x.md" + US + "lost";
    p.settings.taskMeta = { [key]: { created: 1700000000000 } };
    v.put("x.md", "- [ ] lost\n");
    v.nextModifyError = new Error("EACCES"); // the disk write fails
    await p.migrateLegacyTaskMeta();
    h.eq(Object.keys(p.settings.taskMeta), [key], "the entry is kept for the next boot");
    v.put("x.md", "- [ ] lost\n");
    await p.migrateLegacyTaskMeta(); // …and goes through when the write can
    h.eq(p.settings.taskMeta, {}, "consumed once written");
    h.eq(v.disk.get("x.md").data, "- [ ] lost ➕ 2023-11-14\n", "with its date");
    await p.config.flush();
    await h.teardown(p);
  });

  // ------------------------------------------------------ swallowed errors
  await t("H3 the explorer ＋ button and the 'new sub-page' row report a failed create", async () => {
    const { v, p } = bare();
    p.service = { createChild: async () => { throw new bindings.BranchError("conflict", "Folder/Untitled.md"); } };
    v.folders.add("Folder");
    v.put("Folder.md", "");
    const file = v.getFileByPath("Folder.md");
    const item = { file, selfEl: h.makeEl("div") };
    p.decorateAddButton({}, item);
    const btn = item.__bnAddBtn;
    h.ok(btn && btn.listenerCount("click") === 1, "the ＋ is wired");
    btn.fire("click", { button: 0 });
    await h.sleep(20);
    h.eq(h.notices.length, 1, "the failure reaches the user (it used to vanish)");
    h.ok(
      h.notices[0].msg.includes("Folder/Untitled.md") && h.notices[0].msg.includes(p.t("conflict")),
      "as a notice naming the problem and the path: " + h.notices[0].msg
    );
    // the "＋ 新建子页面" row of a bn-children block
    p.files = { get: () => undefined, children: () => [] };
    const folder = new obsidian.TFolder();
    folder.path = "Folder";
    folder.name = "Folder";
    folder.children = [];
    const el = h.makeEl("div");
    p.renderChildrenBlock(el, { folder, opts: { recursive: false, time: false, grid: false, kind: "all" } });
    const row = el.children.find((c) => c.className === "bn-child-add");
    h.ok(row, "the row is rendered");
    row.fire("click", {});
    await h.sleep(20);
    h.eq(h.notices.length, 2, "reported as well");
  });

  // --------------------------------------------------------- auto icon
  async function autoIconCase(rs, withNote) {
    const env = h.makeEnv();
    if (withNote) env.app.vault.put(CONFIG_NOTE, h.noteText(N0));
    if (rs) env.app.plugins.plugins["remotely-save"] = rs;
    const v = env.app.vault;
    const p = await h.boot(bindings, env, obsidian);
    v.put("New note.md", "");
    p.__collectAutoIconCreate(v.getFileByPath("New note.md"));
    await h.sleep(1150);
    await p.config.flush();
    const icon = p.settings.icons["New note.md"];
    const note = await v.adapter.exists(CONFIG_NOTE);
    await h.teardown(p);
    return { icon, note, log: h.logs.log.join("\n") };
  }
  await t("H4a auto icon is skipped while Remotely Save is syncing (the note came from another device)", async () => {
    const r = await autoIconCase({ isSyncing: true }, true);
    h.eq(r.icon, undefined, "no random icon");
    h.ok(r.log.includes("auto icon skipped"), "and it says why");
  });
  await t("H4b …and while the config note has not reached this device and a sync plugin is installed", async () => {
    const r = await autoIconCase({ isSyncing: false }, false);
    h.eq(r.icon, undefined, "no random icon");
    h.eq(r.note, false, "and no note is created behind the sync's back");
  });
  await t("H4c a human-created note still gets its icon (no sync running)", async () => {
    const r = await autoIconCase({ isSyncing: false }, true);
    h.ok(typeof r.icon === "string" && r.icon.length > 0, "icon assigned: " + r.icon);
  });
  await t("H4d a genuine first run (no note, no sync plugin) keeps auto icon", async () => {
    const r = await autoIconCase(null, false);
    h.ok(typeof r.icon === "string" && r.icon.length > 0, "icon assigned: " + r.icon);
    h.eq(r.note, true, "the note is created by that first real write");
  });

  // ------------------------------------------- a big config note
  // H6 starts from a note as the plugin itself lays it out: the slots around
  // the tree are what it writes for N0 (a hand-ordered host slot is normalized
  // by the first save, which would rightly count as a rewrite).
  const slotEnv = h.makeEnv();
  slotEnv.app.vault.put(CONFIG_NOTE, h.noteText(N0));
  const slotPlugin = await h.boot(bindings, slotEnv, obsidian);
  await slotPlugin.saveSettings();
  await slotPlugin.config.flush();
  const written = bindings.parseJsonBlock(h.readNote(slotEnv));
  await h.teardown(slotPlugin);
  const notes = [
    [
      "generated",
      h.noteText(
        Object.assign({}, written, { orderEditor: Object.assign({}, written.orderEditor, { index: makeBigTree() }) })
      ),
    ],
  ];
  if (LIVE_NOTE) notes.push(["real", fs.readFileSync(LIVE_NOTE, "utf8")]);
  for (const [kind, live] of notes) {
    const data = bindings.parseJsonBlock(live);
    await t("H5 a " + kind + " Beautify.md: tree → maps → tree is lossless", async () => {
      h.ok(data && data.orderEditor && data.orderEditor.index, "the note parses");
      const maps = bindings.bnMapsFromTree(data.orderEditor.index);
      let iconNodes = 0;
      const count = (arr) => {
        for (const wrap of arr || []) {
          const name = Object.keys(wrap)[0];
          const attrs = wrap[name] || {};
          if (attrs.icon) iconNodes++;
          count(attrs.children);
        }
      };
      count(data.orderEditor.index.children);
      h.eq(Object.keys(maps.icons).length, iconNodes, "every icon node of the tree is in the flat icon map");
      const again = bindings.bnTreeFromMaps(maps.index, maps.icons);
      h.same(again, data.orderEditor.index, "re-serialized tree is identical, node order included");
      const maps2 = bindings.bnMapsFromTree(again);
      h.same(Array.from(maps2.index), Array.from(maps.index), "saved orders identical");
    });

    await t("H6 a " + kind + " Beautify.md through the plugin's own save path: icons and orders do not drift", async () => {
      const env = h.makeEnv();
      const v = env.app.vault;
      v.put(CONFIG_NOTE, live);
      const mods = { n: 0 };
      const orig = v.modify.bind(v);
      v.modify = async (...a) => (mods.n++, orig(...a));
      const p = await h.boot(bindings, env, obsidian);
      h.eq(Object.keys(p.settings.icons).length, Object.keys(bindings.bnMapsFromTree(data.orderEditor.index).icons).length, "icons loaded into memory");
      h.eq(p.order.store.keys().size, bindings.bnMapsFromTree(data.orderEditor.index).index.size, "saved orders loaded into memory");
      await p.saveSettings(); // nothing changed
      await p.config.flush();
      h.eq(mods.n, 0, "an unchanged save does not rewrite the note");
      h.same(v.disk.get(CONFIG_NOTE).data, live, "file byte-identical");
      // a real order change on the vault root
      const rootNames = data.orderEditor.index.children.map((n) => Object.keys(n)[0]);
      p.order.saveFolderOrder({ path: "/", isRoot: () => true }, rootNames.slice().reverse());
      await h.sleep(600);
      await p.config.flush();
      h.eq(mods.n, 1, "one write");
      const after = bindings.parseJsonBlock(h.readNote(env));
      const mapsBefore = bindings.bnMapsFromTree(data.orderEditor.index);
      const mapsAfter = bindings.bnMapsFromTree(after.orderEditor.index);
      // (the flat icon map's KEY ORDER follows the tree walk, and the root order
      // this very test reversed — so compare content, not key order)
      const iconPairs = (o) => Object.keys(o).sort().map((k) => k + "=" + o[k]).join("|");
      h.same(iconPairs(mapsAfter.icons), iconPairs(mapsBefore.icons), "all icons identical after the write");
      const expected = new Map(mapsBefore.index);
      expected.set("/", rootNames.slice().reverse());
      h.same(Array.from(mapsAfter.index).sort(), Array.from(expected).sort(), "only the root order changed");
      h.eq(after.host, data.host, "host slot identical");
      h.eq(after.branchNote, data.branchNote, "branchNote slot identical");
      h.eq(after.migratedFrom, data.migratedFrom, "migratedFrom identical");
      h.eq(h.readNote(env).split("\n")[0], live.split("\n")[0], "prose line preserved");
      await h.teardown(p);
    });
  }

  // ------------------------------------------------- pure helpers
  await t("H7 pure helpers (regression)", async () => {
    const lines = [
      "- [ ] 买牛奶 📅 2026-12-20 ➕ 2026-12-01 ✅ 2026-12-03",
      "  - [x] done thing 🛫 2026-11-30 ⏳ 2026-12-01 🔺",
      "- [-] cancelled ✅ 2026-01-01 ❌ 2026-01-02",
      "1. [ ] ordered task ⏫",
    ];
    // serializeTaskLine writes a canonical order (priority, 🛫 ⏳ 📅 ➕, then
    // the status stamp) and only carries the stamp that matches the status:
    // an open task has no ✅ and a cancelled one keeps just its ❌ — which is
    // how un-checking a task drops its done date.
    const canon = [
      "- [ ] 买牛奶 📅 2026-12-20 ➕ 2026-12-01",
      "  - [x] done thing 🔺 🛫 2026-11-30 ⏳ 2026-12-01",
      "- [-] cancelled ❌ 2026-01-02",
      "1. [ ] ordered task ⏫",
    ];
    for (let i = 0; i < lines.length; i++) {
      const task = bindings.parseTaskLine(lines[i]);
      h.ok(!!task, "parses: " + lines[i]);
      if (!task) continue;
      const out = bindings.serializeTaskLine(task);
      h.eq(out, canon[i], "serialize(parse(x)) in canonical form: " + lines[i]);
      h.eq(bindings.serializeTaskLine(bindings.parseTaskLine(out)), canon[i], "canonical form is stable: " + canon[i]);
      // every field survives the round trip, bar a stamp that contradicts the status
      const before = bindings.parseTaskLine(lines[i]);
      const after = bindings.parseTaskLine(out);
      for (const f of ["indent", "marker", "status", "description", "icon", "priority", "createdDate", "cancelledDate", "dueDate", "scheduledDate", "startDate"]) {
        h.eq(after[f], before[f], "field kept: " + f + " of " + lines[i]);
      }
      h.eq(after.doneDate, before.status === "done" ? before.doneDate : "", "done date kept only on a done task: " + lines[i]);
    }
    h.eq(bindings.serializeTaskLine(bindings.parseTaskLine("- [x] t ✅ 2026-12-03")), "- [x] t ✅ 2026-12-03", "a done task keeps its ✅");
    h.eq(bindings.parseTaskLine("- [ ] "), null, "empty task is no task");
    const r = bindings.taskDateHideRanges(lines[0]);
    h.eq(lines[0].slice(r[0].from, r[0].to), " ➕ 2026-12-01 ✅ 2026-12-03", "hidden range");
    h.eq(bindings.movedNames(["a", "b", "c"], "c", "top"), ["c", "a", "b"], "movedNames top");
    h.eq(bindings.movedNames(["a", "b", "c"], "a", "up"), null, "movedNames at edge = no-op");
    h.eq(bindings.insertedNames(["a", "b", "c"], "c", "a", "before"), ["c", "a", "b"], "insertedNames before");
    h.eq(bindings.insertedNames(["a", "b", "c"], "c", "a", "after"), ["a", "c", "b"], "insertedNames after");
    h.eq(bindings.insertedNames(["a", "b", "c"], "b", "a", "before"), ["b", "a", "c"], "b really moves in front of a");
    h.eq(bindings.insertedNames(["a", "b", "c"], "b", "c", "before"), null, "already there = no-op");
    h.eq(bindings.insertedNames(["a", "b", "c"], "a", "zz"), null, "anchor missing = no-op");
    h.eq(bindings.mergedOrder(["z", "a", "q"], ["a", "b", "z"]), ["z", "a", "b"], "mergedOrder");
    const heads = bindings.bnParseHeadings("---\ntitle: x\n---\n# 1 **粗**体\n```md\n# not a heading\n```\n## 1.1 子 `code`\n");
    h.eq(heads.map((x) => [x.level, x.text, x.line]), [[1, "1 粗体", 3], [2, "1.1 子 code", 7]], "headings");
    const idx = bindings.indexAfterFolderRename(new Map([["a", ["x"]], ["a/b", ["y"]], ["c", ["z"]]]), "a", "d");
    h.eq(Array.from(idx).sort(), [["c", ["z"]], ["d", ["x"]], ["d/b", ["y"]]].sort(), "indexAfterFolderRename");
  });

  return true;
}

main()
  .then(() => h.finish("test-misc"))
  .catch((e) => {
    h.out("TEST CRASH: " + (e && e.stack ? e.stack : e));
    h.out(h.logs.error.join("\n"));
    process.exit(2);
  });
