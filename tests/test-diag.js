"use strict";
// Problem 2 — the startup self-check. It used to raise "⚠️ 异常" whenever no
// explorer view existed 800ms after layout-ready (the Android report), and it
// probed exactly once. Now: no view is never a fault, and a real fault is
// reported only when it is still there after every re-probe.
const h = require("./harness");
const { CONFIG_NOTE } = h;

const N0 = {
  migratedFrom: [],
  branchNote: { language: "zh", drafts: {} },
  orderEditor: { dragToReorder: true, showMoveActions: false, index: {} },
  host: { showCounts: true, iconsImported: true, hideImported: true },
};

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
async function up() {
  const env = h.makeEnv();
  env.app.vault.put(CONFIG_NOTE, h.noteText(N0));
  const p = await h.boot(bindings, env, obsidian);
  return { env, p };
}
function addExplorer(env) {
  const view = h.makeExplorerView(env);
  env.app.workspace.leaves.push({ type: "file-explorer", view });
  return view;
}
// run passes first..last (inclusive) without waiting
function probe(p, first, last) {
  for (let i = first; i <= last; i++) p.__diagnose(i);
}

async function main() {
  const RETRIES = Array.isArray(bindings.DIAG_RETRY_MS) ? bindings.DIAG_RETRY_MS : null;
  h.ok(!!RETRIES && RETRIES.length >= 3, "re-probe schedule defined: " + JSON.stringify(RETRIES));
  const LAST = RETRIES ? RETRIES.length : 0;

  await t("F1 NO explorer view at all (the Android case): never reported, on any pass", async () => {
    const { p } = await up();
    p.__diagnose();
    h.eq(h.notices.length, 0, "no Notice on the first pass");
    h.ok(!p.__diagTimer, "nothing to re-probe: no view is not a fault");
    probe(p, 1, LAST);
    h.eq(h.notices.length, 0, "and none on any later pass");
    h.ok(!p.__diagTimer, "no timer left");
    h.ok(h.logs.log.some((l) => l.includes("文件列表视图 0 个")), "the count is still logged to the console");
    h.ok(!h.logs.log.some((l) => l.includes("未找到文件列表视图")), "but not called a problem any more");
    await h.teardown(p);
  });

  await t("F2 a view that EXISTS but is never patched: reported once, after the last re-probe", async () => {
    const { env, p } = await up();
    addExplorer(env);
    p.order.sortPatched = false; // the prototype patch never landed
    probe(p, 0, LAST - 1);
    h.eq(h.notices.length, 0, "silent through the early passes");
    h.ok(!!p.__diagTimer, "still re-probing");
    p.__diagnose(LAST);
    h.eq(h.notices.length, 1, "one Notice from the final pass");
    const msg = h.notices[0] ? h.notices[0].msg : "";
    h.ok(msg.includes("⚠️ 异常"), "marked abnormal");
    h.ok(msg.includes("排序原型补丁未挂载"), "names the fault");
    h.ok(!msg.includes("未找到文件列表视图"), "the phantom fault is gone");
    await h.teardown(p);
  });

  await t("F3 a fault that heals before the last pass → nothing is shown", async () => {
    const { env, p } = await up();
    addExplorer(env);
    p.order.sortPatched = false;
    p.__diagnose(0);
    h.eq(h.notices.length, 0, "silent at first");
    p.syncViews(); // what the layout-change does once the view is ready
    p.order.sortPatched = true;
    p.__diagnose(1);
    h.eq(h.notices.length, 0, "healed → no Notice");
    h.ok(!p.__diagTimer, "healed: no further re-probe");
    await h.teardown(p);
  });

  await t("F4 healthy from the start: silent, no timer", async () => {
    const { env, p } = await up();
    addExplorer(env);
    p.syncViews();
    p.order.sortPatched = true;
    p.__diagnose();
    h.eq(h.notices.length, 0, "no Notice");
    h.ok(!p.__diagTimer, "no re-probe scheduled");
    await h.teardown(p);
  });

  await t("F5 unload cancels a pending re-probe", async () => {
    const { env, p } = await up();
    addExplorer(env);
    p.order.sortPatched = false;
    p.__diagnose(0);
    h.ok(!!p.__diagTimer, "pending");
    await h.teardown(p);
    h.ok(!p.__diagTimer, "cleared on unload");
    p.__diagnose(LAST);
    h.eq(h.notices.length, 0, "a dead instance reports nothing");
  });

  await t("F6 the real startup path, phone-like (no explorer view): layout-ready → +800ms probe → silent", async () => {
    const env = h.makeEnv();
    env.app.vault.put(CONFIG_NOTE, h.noteText(N0));
    env.setPluginData({
      migratedFrom: ["a", "b"],
      branchNote: {},
      orderEditor: { indexBackup: 'x\n```json\n{"/": ["a", "b", "c"]}\n```' },
      host: {},
    });
    env.app.vault.disk.delete(CONFIG_NOTE); // the config note has not synced to this device yet
    const p = await h.boot(bindings, env, obsidian);
    env.app.workspace.layoutReady();
    await h.sleep(1100);
    h.eq(h.notices.length, 0, "no ⚠️ Notice on a phone-like launch");
    await h.teardown(p);
  });

  return true;
}

main()
  .then(() => h.finish("test-diag"))
  .catch((e) => {
    h.out("TEST CRASH: " + (e && e.stack ? e.stack : e));
    process.exit(2);
  });
