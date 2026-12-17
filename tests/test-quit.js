"use strict";
// Problem 1 — the quit hook. Obsidian 1.14.5 (asar, registerQuitHook):
//   trigger("quit", collector); unless collector.isEmpty() → full-screen
//   "Saving…" + await collector.promise() → window.close()
// So a task must only be added when the plugin really owes the note a write.
const h = require("./harness");
const { CONFIG_NOTE } = h;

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

const { bindings, obsidian } = h.loadBindings(null);
const parseDisk = (env) => bindings.parseJsonBlock(h.readNote(env));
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
async function up(note) {
  const env = h.makeEnv();
  if (note) env.app.vault.put(CONFIG_NOTE, note);
  const p = await h.boot(bindings, env, obsidian);
  return { env, v: env.app.vault, p, quit: env.app.workspace.listeners("quit")[0] };
}
const settle = async () => {
  await h.sleep(520); // store debounce 200ms + config debounce 200ms
  await h.sleep(30);
};

async function main() {
  await t("Q1 nothing unsaved → NO quit task (Obsidian closes without the Saving overlay)", async () => {
    const { p, quit } = await up(h.noteText(N0));
    h.eq(typeof quit, "function", "the quit listener is registered");
    const c = h.makeQuitCollector();
    quit(c);
    h.eq(c.isEmpty(), true, "collector stays empty → no overlay, window closes at once");
    h.eq(p.order.hasPending(), false, "hasPending()");
    await h.teardown(p);
  });

  await t("Q2 an order change <200ms before quitting → task added, order persisted by it", async () => {
    const { env, v, p, quit } = await up(h.noteText(N0));
    p.order.saveFolderOrder({ path: "/", isRoot: () => true }, ["归档", "项目", "笔记"]);
    h.eq(p.order.hasPending(), true, "pending right after the change");
    const c = h.makeQuitCollector();
    quit(c);
    h.eq(c.isEmpty(), false, "a task holds the app open");
    await c.promise();
    h.eq(parseDisk(env).orderEditor.index.children.map((n) => Object.keys(n)[0]), ["归档", "项目", "笔记"], "the new order is on disk");
    h.eq(p.order.hasPending(), false, "nothing pending afterwards");
    h.eq(p.config.dirty, false, "config settled");
    await h.teardown(p);
  });

  await t("Q3 a config write IN FLIGHT → task added and awaited (never cut off half-written)", async () => {
    const { env, v, p, quit } = await up(h.noteText(N0));
    let release;
    const gate = new Promise((r) => (release = r));
    const origRead = v.read.bind(v);
    v.read = async (f) => {
      await gate;
      return origRead(f);
    };
    p.settings.favorites = ["x.md"];
    const saving = p.saveSettings();
    const flushing = p.config.flush(); // the write is now queued and starts running
    for (let i = 0; i < 50 && !p.config.writing; i++) await h.sleep(5);
    h.eq(p.config.writing, true, "precondition: a write is in flight");
    const c = h.makeQuitCollector();
    quit(c);
    h.eq(c.isEmpty(), false, "the in-flight write is awaited");
    release();
    await c.promise();
    await saving;
    await flushing;
    h.eq(parseDisk(env).host.favorites, ["x.md"], "persisted");
    h.eq(p.config.writing, false, "write finished before the promise resolved");
    await h.teardown(p);
  });

  await t("Q4 a write that failed and waits for its backoff retry → task added, data flushed now", async () => {
    const { env, v, p, quit } = await up(h.noteText(N0));
    v.nextModifyError = new Error("EBUSY");
    p.settings.showCounts = false;
    await p.saveSettings();
    await h.sleep(420);
    h.ok(p.config.dirty && p.config.retryTimer, "precondition: dirty + retry scheduled");
    const c = h.makeQuitCollector();
    quit(c);
    h.eq(c.isEmpty(), false, "task added");
    await c.promise();
    h.eq(parseDisk(env).host.showCounts, false, "the change is not lost at quit");
    h.eq(p.config.dirty, false, "settled");
    await h.teardown(p);
  });

  await t("Q5 an index sync (rename) queued but not run yet → task added, key renamed on disk", async () => {
    const { env, v, p, quit } = await up(h.noteText(N0));
    const folder = new obsidian.TFolder();
    folder.path = "归档2";
    folder.name = "归档2";
    folder.parent = { path: "/" };
    v.folders.add("归档2");
    v.trigger("rename", folder, "归档"); // saved-order key must follow the rename
    h.eq(p.order.syncPending, 2, "sync queued (the folder key + its entry in the parent)");
    h.eq(p.order.hasPending(), true, "seen as pending");
    const c = h.makeQuitCollector();
    quit(c);
    h.eq(c.isEmpty(), false, "task added");
    await c.promise();
    h.eq(p.order.syncPending, 0, "sync ran");
    h.eq(parseDisk(env).orderEditor.index.children.map((n) => Object.keys(n)[0]), ["笔记", "项目", "归档2"], "saved order re-keyed and written");
    await h.teardown(p);
  });

  await t("Q6 the task never rejects: a write failing during quit still lets Obsidian close", async () => {
    const { env, v, p, quit } = await up(h.noteText(N0));
    p.order.saveFolderOrder({ path: "/", isRoot: () => true }, ["项目", "归档", "笔记"]);
    v.nextModifyError = new Error("disk full");
    const c = h.makeQuitCollector();
    quit(c);
    h.eq(c.isEmpty(), false, "task added");
    let rejected = false;
    await c.promise().catch(() => (rejected = true));
    h.eq(rejected, false, "resolved (a rejected task leaves Saving… up for good)");
    h.ok(h.logs.error.some((l) => l.includes("disk full")), "the failure is still logged");
    await h.teardown(p);
  });

  await t("Q7 after everything settled a second quit check adds nothing", async () => {
    const { p, quit } = await up(h.noteText(N0));
    p.order.saveFolderOrder({ path: "/", isRoot: () => true }, ["归档", "笔记", "项目"]);
    await settle();
    const c = h.makeQuitCollector();
    quit(c);
    h.eq(c.isEmpty(), true, "no task once the debounced save has landed");
    await h.teardown(p);
  });

  return true;
}

main()
  .then(() => h.finish("test-quit"))
  .catch((e) => {
    h.out("TEST CRASH: " + (e && e.stack ? e.stack : e));
    process.exit(2);
  });
