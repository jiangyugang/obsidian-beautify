"use strict";
// Config note: load / write / adopt / flush — the data-safety tests.
// Every case boots or loads the DEPLOYED main.js through harness.js.
const h = require("./harness");
const { CONFIG_NOTE, BOM } = h;

const T0 = {
  order: true,
  children: [
    { 笔记: { icon: "🏢", order: true, children: [{ "a.md": { icon: "📕" } }, { "笔记.md": {} }] } },
    { 项目: { icon: "💻", children: [{ "b.md": { icon: "📙" } }] } },
    { 归档: { icon: "🔧" } },
  ],
};
const N0 = {
  migratedFrom: ["branch-note", "explorer-order-editor"],
  branchNote: { language: "zh", drafts: {} },
  orderEditor: { dragToReorder: true, showMoveActions: false, index: T0 },
  host: {
    showCounts: true,
    favorites: ["a.md"],
    hideRules: ["attachments"],
    iconsImported: true,
    hideImported: true,
    showHidden: false,
  },
};
// what another device may have written in the meantime
const T1 = JSON.parse(JSON.stringify(T0));
T1.children[0].笔记.children[0]["a.md"].icon = "📗"; // a.md re-iconed remotely
T1.children[1].项目.children = [{ "b.md": { icon: "📙" } }, { "c.md": { icon: "📘" } }];
const N1 = {
  migratedFrom: N0.migratedFrom,
  branchNote: { language: "en", drafts: {} },
  orderEditor: { dragToReorder: true, showMoveActions: false, index: T1 },
  host: Object.assign({}, N0.host, { favorites: ["b.md"], hideRules: ["attachments", "assets"] }),
};
// the old data.json this vault still carries (migration residue)
const LEGACY = {
  migratedFrom: ["branch-note", "explorer-order-editor"],
  branchNote: { language: "zh", drafts: {} },
  orderEditor: { indexBackup: 'order note\n```json\n{"/": ["b.md", "a.md"], "归档": ["x.md", "y.md"]}\n```' },
  host: {
    childTemplatePath: "",
    showCounts: false,
    icons: { "old.md": "📌" },
    iconsImported: true,
    hideRules: ["attachments"],
    hideImported: true,
    showHidden: false,
  },
};

const { bindings, obsidian } = h.loadBindings(null);
const FULL = h.noteText(N0).length; // the intact note, for cutting damaged ones
const parseDisk = (env) => bindings.parseJsonBlock(h.readNote(env));
const rootOrder = (tree) => tree.children.map((n) => Object.keys(n)[0]);

function fresh(note) {
  const env = h.makeEnv();
  if (note != null) env.app.vault.put(CONFIG_NOTE, note);
  return env;
}
async function cfgOnly(env) {
  const p = h.makePlugin(bindings, env, obsidian);
  await p.config.load();
  return p.config;
}
function countModifies(env) {
  const v = env.app.vault;
  const state = { modifies: 0 };
  const orig = v.modify.bind(v);
  v.modify = async (...a) => {
    state.modifies++;
    return orig(...a);
  };
  return state;
}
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

async function main() {
  // ---------------------------------------------------------------- A. load()
  await t("A1 note present and valid: loaded, baselined, NOT written", async () => {
    const text = h.noteText(N0);
    const env = fresh(text);
    const v = env.app.vault;
    const before = v.disk.get(CONFIG_NOTE).mtime;
    const cfg = await cfgOnly(env);
    h.eq(cfg.data, N0, "data = the parsed note");
    h.ok(cfg.lastWritten === text, "baseline = the boot text");
    h.ok(cfg.hasBaseline(), "hasBaseline()");
    h.eq(cfg.missingAtBoot, false, "missingAtBoot");
    h.eq(cfg.unreadable, false, "unreadable");
    h.eq(v.disk.get(CONFIG_NOTE).mtime, before, "boot does not touch the file");
    h.eq(env.loadDataCalls(), 0, "data.json is not even read");
  });

  for (const [name, bad] of [
    ["empty", ""],
    ["blank", "   \n\n"],
    ["truncated json", h.noteText(N0).slice(0, Math.floor(FULL * 0.7))],
    ["unterminated block", "```json\n{"],
  ]) {
    await t("A2 note present but unreadable (" + name + "): never replaced by data.json", async () => {
      const env = fresh(bad);
      env.setPluginData(LEGACY);
      const v = env.app.vault;
      const before = v.disk.get(CONFIG_NOTE);
      const cfg = await cfgOnly(env);
      h.eq(cfg.unreadable, true, "flagged unreadable");
      h.eq(cfg.data, {}, "runs on empty memory, not on legacy data");
      h.ok(!cfg.hasBaseline(), "no baseline");
      h.eq(cfg.missingAtBoot, false, "not 'missing'");
      h.eq(v.disk.get(CONFIG_NOTE), before, "the file is left exactly as it was");
      h.eq(env.loadDataCalls(), 0, "data.json is not consulted");
    });
  }

  await t("A3 note absent + legacy data.json: imported INTO MEMORY, note not created", async () => {
    const env = fresh(null);
    env.setPluginData(LEGACY);
    const v = env.app.vault;
    const cfg = await cfgOnly(env);
    h.eq(cfg.data, LEGACY, "legacy data is what the plugin runs on");
    h.eq(cfg.missingAtBoot, true, "missingAtBoot");
    h.ok(!cfg.hasBaseline(), "no baseline");
    h.eq(await v.adapter.exists(CONFIG_NOTE), false, "no Beautify.md is created at boot");
  });

  await t("A4 note absent, nothing to import: still no note created", async () => {
    const env = fresh(null);
    const v = env.app.vault;
    const cfg = await cfgOnly(env);
    h.eq(cfg.missingAtBoot, true, "missingAtBoot");
    h.eq(await v.adapter.exists(CONFIG_NOTE), false, "no Beautify.md");
    h.eq(Object.keys(cfg.data).sort(), ["branchNote", "migratedFrom", "orderEditor"], "default memory");
  });

  await t("A5 legacy Notionify.md: imported, Beautify.md not created", async () => {
    const env = fresh(null);
    env.app.vault.put("Notionify.md", h.noteText(N0));
    const cfg = await cfgOnly(env);
    h.eq(cfg.data, N0, "imported from the legacy note");
    h.eq(cfg.missingAtBoot, true, "missingAtBoot");
    h.eq(await env.app.vault.adapter.exists(CONFIG_NOTE), false, "no Beautify.md yet");
  });

  // ------------------------------------------------------------------ B. write()
  await t("B1 no note at boot: nothing is written until the first real change", async () => {
    const env = fresh(null);
    env.setPluginData(LEGACY);
    const v = env.app.vault;
    const m = countModifies(env);
    const p = await h.boot(bindings, env, obsidian);
    h.eq(await v.adapter.exists(CONFIG_NOTE), false, "boot (with a v1.x order migration pending) creates nothing");
    h.eq(m.modifies, 0, "no write");
    h.eq(p.order.store.keys().size, 2, "the legacy order is still usable in memory");
    h.eq(p.config.missingAtBoot, true, "still pending after boot");
    p.settings.favorites = ["local.md"];
    await p.saveSettings();
    await p.config.flush();
    h.eq(await v.adapter.exists(CONFIG_NOTE), true, "the first real change creates the note");
    await h.sleep(350); // the held-back order migration follows right behind
    await p.config.flush();
    await h.sleep(30);
    const disk = parseDisk(env);
    h.eq(disk.host.favorites, ["local.md"], "with the change");
    h.eq(disk.host.icons, undefined, "icons are not duplicated into the host slot");
    h.eq(!!(disk.orderEditor.index && disk.orderEditor.index.order), true, "the held-back migration put the order in as a tree");
    h.eq(
      disk.orderEditor.index.children.map((n) => Object.keys(n)[0]).sort(),
      ["a.md", "b.md", "old.md", "归档"].sort(),
      "tree = the migrated index, with the legacy flat icon (old.md) inlined"
    );
    h.eq(
      disk.orderEditor.index.children.map((n) => n["old.md"]).filter(Boolean)[0].icon,
      "📌",
      "legacy icon value preserved in the tree"
    );
    h.eq(p.order.store.get("/"), ["b.md", "a.md"], "order still in memory");
    h.eq(Object.keys(p.settings.icons).length, 1, "legacy icon kept in memory");
    h.eq(p.config.missingAtBoot, false, "no longer pending");
    h.ok(p.config.hasBaseline(), "baselined by the create");
    h.eq(p.config.dirty, false, "queue settled");
    await h.teardown(p);
  });

  await t("B2 no note at boot, the real one arrives, THEN a local change: the real note wins untouched", async () => {
    const env = fresh(null);
    env.setPluginData(LEGACY);
    const v = env.app.vault;
    const p = await h.boot(bindings, env, obsidian);
    const remote = h.noteText(N0);
    v.put(CONFIG_NOTE, remote, { stripped: false }); // a sync client delivered it; the watcher missed it
    p.settings.favorites = ["local.md"];
    await p.saveSettings();
    await p.config.flush();
    await h.sleep(30);
    h.eq(h.readNote(env), remote, "the real note is byte-identical — default/legacy memory never went over it");
    h.eq(p.settings.favorites, ["a.md"], "runtime settings now mirror the real note");
    h.eq(p.order.store.get("/"), rootOrder(T0), "order reloaded from the real note");
    h.eq(Object.keys(p.settings.icons).sort(), ["归档", "笔记", "笔记/a.md", "项目", "项目/b.md"].sort(), "icons from the tree, not the legacy flat map");
    h.eq(p.config.missingAtBoot, false, "pending cleared");
    h.eq(p.config.dirty, false, "nothing left to flush");
    h.eq(p.config.dirtySlots.size, 0, "no dirty slots linger");
    await h.teardown(p);
  });

  await t("B3 external change not yet adopted + local write: merge, do not clobber", async () => {
    const env = fresh(h.noteText(N0));
    const v = env.app.vault;
    const m = countModifies(env);
    const p = await h.boot(bindings, env, obsidian);
    const remote = h.noteText(N1);
    v.put(CONFIG_NOTE, remote, { stripped: false }); // newer copy on disk, no event delivered yet
    p.settings.showCounts = false;
    await p.saveSettings();
    await p.config.flush();
    await h.sleep(30);
    const disk = parseDisk(env);
    h.eq(disk.orderEditor, N1.orderEditor, "the untouched order/icons slot comes from the remote copy");
    h.eq(disk.branchNote, N1.branchNote, "an untouched slot is adopted wholesale");
    h.eq(disk.host.showCounts, false, "the local change is persisted");
    h.eq(disk.host.favorites, N0.host.favorites, "(known limit) a dirty host slot keeps its whole local value");
    h.eq(p.order.store.get("/"), rootOrder(T0), "order in memory follows the adopted slot");
    h.eq(p.extraIconOf("笔记/a.md"), "📗", "remote icon change applied in memory");
    h.eq(m.modifies, 1, "exactly one modify (the merged write)");
    h.eq(p.config.lastWritten, h.readNote(env), "baseline = what was written");
    h.eq(p.config.dirty, false, "queue settled once flush() resolves");
    await h.teardown(p);
  });

  await t("B4 BOM: boot via cachedRead, write via vault.read — no false 'external change'", async () => {
    const env = fresh(BOM + h.noteText(N0));
    const v = env.app.vault;
    const m = countModifies(env);
    const p = await h.boot(bindings, env, obsidian);
    p.settings.showCounts = false;
    await p.saveSettings();
    await p.config.flush();
    await h.sleep(30);
    h.eq(m.modifies, 1, "one write, no adoption ping-pong");
    h.eq(h.logs.log.filter((l) => l.includes("config note changed on disk")).length, 0, "no adoption was triggered");
    h.eq(parseDisk(env).host.showCounts, false, "change persisted");
    await h.teardown(p);
  });

  await t("B5 unterminated json block: a write must not pass for a save", async () => {
    const broken = h.noteText(N0).slice(0, FULL - 40); // most of the json, no closing fence
    h.ok(bindings.parseJsonBlock(broken) === null, "precondition: this text really does not parse");
    const env = fresh(broken);
    const v = env.app.vault;
    const m = countModifies(env);
    const p = await h.boot(bindings, env, obsidian);
    h.eq(p.config.unreadable, true, "booted unreadable");
    p.settings.showCounts = false;
    await p.saveSettings();
    await h.sleep(400);
    h.eq(v.adapter && (await v.adapter.read(CONFIG_NOTE)), broken, "the damaged file is not touched");
    h.eq(m.modifies, 0, "no modify call");
    h.eq(p.config.dirty, true, "the change stays pending");
    h.ok(
      h.logs.warn.some((l) => l.includes("no valid json block")),
      "the refusal is logged (the copy cannot be adopted, so nothing is written over it)"
    );
    // the file becomes readable (sync finished / restored) → adopted, flag cleared
    v.put(CONFIG_NOTE, h.noteText(N0), { stripped: false });
    await p.__cfgCheckNow(true);
    h.eq(p.config.unreadable, false, "adopted once readable");
    h.eq(p.settings.favorites, ["a.md"], "real settings in memory");
    h.eq(h.readNote(env), h.noteText(N0), "still not overwritten");
    await h.teardown(p);
  });

  // An empty, block-less or damaged note at boot is most often a sync client
  // that has not finished writing it. Filling it with default/legacy memory
  // used to make that copy the NEWEST one — and Remotely Save's default
  // conflict rule ("keep_newer") then spread the defaults to every device.
  for (const [name, bad] of [
    ["empty", ""],
    ["prose only, no block", "some text of mine\n"],
    ["a closed block with broken json", '```json\n{ "host": }\n```\n'],
  ]) {
    await t("B6 an unreadable note at boot (" + name + "): never filled from default data; the real note is adopted when it arrives", async () => {
      const env = fresh(bad);
      env.setPluginData(LEGACY);
      const v = env.app.vault;
      const m = countModifies(env);
      const p = await h.boot(bindings, env, obsidian);
      h.eq(p.config.unreadable, true, "booted unreadable");
      p.settings.favorites = ["new.md"];
      await p.saveSettings();
      await p.config.flush();
      await p.config.flush(); // …and through what a backoff retry would do
      h.eq(m.modifies, 0, "no modify call");
      h.eq(await v.adapter.read(CONFIG_NOTE), bad, "the file is exactly as it was");
      h.eq(p.config.dirty, true, "the change stays pending");
      h.ok(p.config.retryTimer, "a retry is scheduled");
      // a sync client delivers the real note → adopted; the default memory yields
      v.put(CONFIG_NOTE, h.noteText(N0), { stripped: false });
      await p.__cfgCheckNow(true);
      h.eq(p.config.unreadable, false, "flag cleared by the adoption");
      h.eq(p.settings.favorites, ["a.md"], "the real settings, not the default memory");
      await p.config.flush();
      h.eq(h.readNote(env), h.noteText(N0), "the real note is byte-identical");
      h.eq(m.modifies, 0, "nothing was ever written over it");
      h.eq(p.config.dirty, false, "and nothing is left pending");
      await h.teardown(p);
    });
  }

  await t("B7 nothing to change: no rewrite of the note", async () => {
    const env = fresh(h.noteText(N0));
    const m = countModifies(env);
    const cfg = await cfgOnly(env);
    cfg.writeSlot("host", N0.host);
    await cfg.flush();
    h.eq(m.modifies, 0, "identical body → vault.modify is skipped");
    h.eq(cfg.dirty, false, "counted as flushed");
  });

  await t("B8 a failed write keeps the data and flush() at quit/unload really retries it", async () => {
    const env = fresh(h.noteText(N0));
    const v = env.app.vault;
    const p = await h.boot(bindings, env, obsidian);
    v.nextModifyError = new Error("EBUSY: resource busy");
    p.settings.showCounts = false;
    await p.saveSettings();
    await h.sleep(400);
    h.eq(p.config.dirty, true, "still dirty after the failed write");
    h.ok(p.config.retryTimer, "a backoff retry is scheduled");
    h.eq(parseDisk(env).host.showCounts, true, "not on disk yet");
    await p.config.flush();
    h.eq(p.config.dirty, false, "flush() did not drop it");
    h.ok(!p.config.retryTimer, "retry timer cleared");
    h.eq(parseDisk(env).host.showCounts, false, "persisted by flush()");
    await h.teardown(p);
  });

  await t("B9 no note at boot + Remotely Save: creating it waits — a default note must not pre-empt the real one", async () => {
    const env = fresh(null);
    env.setPluginData(LEGACY);
    const v = env.app.vault;
    const rs = { isSyncing: true };
    env.app.plugins.plugins["remotely-save"] = rs;
    const p = await h.boot(bindings, env, obsidian);
    p.settings.favorites = ["local.md"];
    await p.saveSettings();
    await p.config.flush();
    h.eq(await v.adapter.exists(CONFIG_NOTE), false, "a sync is running → nothing is created");
    h.eq(p.config.dirty, true, "the change stays pending");
    rs.isSyncing = false;
    await p.config.flush();
    h.eq(await v.adapter.exists(CONFIG_NOTE), false, "sync over, still inside the grace period after boot → nothing is created");
    // the sync delivers the real note: it wins, the default/legacy memory yields
    v.put(CONFIG_NOTE, h.noteText(N0), { stripped: false });
    await p.__cfgCheckNow(true);
    h.eq(p.settings.favorites, ["a.md"], "the real settings");
    h.eq(h.readNote(env), h.noteText(N0), "byte-identical");
    h.eq(p.config.missingAtBoot, false, "no longer pending");
    await p.config.flush();
    h.eq(p.config.dirty, false, "settled without a write");
    await h.teardown(p);

    // the grace period is over and no note ever came: a genuine first run
    const env2 = fresh(null);
    env2.setPluginData(LEGACY);
    env2.app.plugins.plugins["remotely-save"] = { isSyncing: false };
    const p2 = await h.boot(bindings, env2, obsidian);
    p2.__bootAt = Date.now() - 3 * 60 * 1000;
    p2.settings.favorites = ["local.md"];
    await p2.saveSettings();
    await p2.config.flush();
    h.eq(await env2.app.vault.adapter.exists(CONFIG_NOTE), true, "created once the grace period has passed");
    h.eq(bindings.parseJsonBlock(h.readNote(env2)).host.favorites, ["local.md"], "with the change");
    await h.teardown(p2);

    // a sync that runs for a very long time does not block it for good
    const env3 = fresh(null);
    env3.app.plugins.plugins["remotely-save"] = { isSyncing: true };
    const p3 = await h.boot(bindings, env3, obsidian);
    p3.__bootAt = Date.now() - 11 * 60 * 1000;
    p3.settings.favorites = ["local.md"];
    await p3.saveSettings();
    await p3.config.flush();
    h.eq(await env3.app.vault.adapter.exists(CONFIG_NOTE), true, "created after the 10-minute cap, sync running or not");
    await h.teardown(p3);
  });

  await t("B10 another adoption is in flight: the local write waits — the synced copy is never clobbered by pre-adoption memory", async () => {
    const env = fresh(h.noteText(N0));
    const v = env.app.vault;
    const m = countModifies(env);
    const p = await h.boot(bindings, env, obsidian);
    const remote = h.noteText(N1);
    v.put(CONFIG_NOTE, remote, { stripped: false }); // newer copy on disk
    p.__cfgAdopting = true; // …and an adoption of it has started and is still running
    p.settings.showCounts = false;
    await p.saveSettings();
    await p.config.flush();
    h.eq(h.readNote(env), remote, "the newer copy is untouched");
    h.eq(m.modifies, 0, "no write went ahead");
    h.eq(p.config.dirty, true, "the change stays pending");
    // that adoption finishes: it keeps the local dirty slot and flushes it
    p.__cfgAdopting = false;
    await p.__adoptExternalConfig(true);
    await p.config.flush();
    await h.sleep(30);
    const disk = parseDisk(env);
    h.eq(disk.orderEditor, N1.orderEditor, "the remote order/icons slot");
    h.eq(disk.host.showCounts, false, "the local change persisted on top of it");
    h.eq(m.modifies, 1, "exactly one write: the merged one");
    h.eq(p.config.dirty, false, "settled");
    await h.teardown(p);
  });

  await t("B11 the note turns unreadable mid-session (a sync client mid-write): the write waits, then lands on the re-read copy", async () => {
    const env = fresh(h.noteText(N0));
    const v = env.app.vault;
    const m = countModifies(env);
    const p = await h.boot(bindings, env, obsidian);
    v.put(CONFIG_NOTE, "", { stripped: false }); // cut to zero while being rewritten
    p.settings.showCounts = false;
    await p.saveSettings();
    await p.config.flush();
    h.eq(await v.adapter.read(CONFIG_NOTE), "", "left alone while it cannot be read back");
    h.eq(m.modifies, 0, "no write");
    h.eq(p.config.dirty, true, "pending");
    h.ok(p.config.unreadableSince > 0, "the wait is timed");
    // the rewrite completes → adopted → the pending change is merged and written
    v.put(CONFIG_NOTE, h.noteText(N1), { stripped: false });
    await p.config.flush();
    await h.sleep(30);
    const disk = parseDisk(env);
    h.eq(disk.orderEditor, N1.orderEditor, "the new copy's order/icons slot");
    h.eq(disk.host.showCounts, false, "the local change on top");
    h.eq(m.modifies, 1, "one merged write");
    h.eq(p.config.unreadableSince, 0, "timer reset");
    await h.teardown(p);
  });

  await t("B11b a copy that STAYS unreadable: a truncated block is never patched over; a damaged closed one is rebuilt from the last-good memory", async () => {
    const env = fresh(h.noteText(N0));
    const v = env.app.vault;
    const m = countModifies(env);
    const p = await h.boot(bindings, env, obsidian);
    const cut = "```json\n{ \"host\": ";
    v.put(CONFIG_NOTE, cut, { stripped: false });
    p.settings.showCounts = false;
    await p.saveSettings();
    await p.config.flush();
    h.eq(m.modifies, 0, "not at first");
    p.config.unreadableSince = Date.now() - 16000; // it has been like this for a while
    await p.config.flush();
    h.eq(m.modifies, 0, "…and never: an unterminated block is left alone");
    h.eq(await v.adapter.read(CONFIG_NOTE), cut, "file untouched");
    h.ok(h.logs.error.some((l) => l.includes("unterminated")), "the refusal is logged");
    // a closed block with broken json, on the other hand, gets the last-good copy back
    v.put(CONFIG_NOTE, "```json\n{ broken }\n```\n", { stripped: false });
    await p.config.flush();
    h.eq(m.modifies, 0, "a NEW unreadable text starts the wait over");
    p.config.unreadableSince = Date.now() - 16000;
    await p.config.flush();
    await h.sleep(30);
    h.eq(m.modifies, 1, "rebuilt from memory");
    const disk = parseDisk(env);
    h.eq(disk.host.showCounts, false, "with the pending change");
    h.eq(disk.orderEditor, N0.orderEditor, "and the last-good order/icons");
    h.eq(p.config.dirty, false, "settled");
    await h.teardown(p);
  });

  await t("B12 a note the vault has not indexed (the adapter fallback path) obeys the same rule", async () => {
    const env = fresh(h.noteText(N0));
    const v = env.app.vault;
    const p = await h.boot(bindings, env, obsidian);
    const getByPath = v.getFileByPath;
    v.getFileByPath = (p2) => (p2 === CONFIG_NOTE ? null : getByPath(p2)); // the index lost the note
    v.put(CONFIG_NOTE, h.noteText(N1), { stripped: false }); // a newer copy arrived, un-adopted
    p.settings.showCounts = false;
    await p.saveSettings();
    await p.config.flush();
    const disk = parseDisk(env);
    h.eq(disk.orderEditor, N1.orderEditor, "the newer copy's untouched slot survives");
    h.eq(disk.host.showCounts, false, "the local change lands on top of it");
    h.eq(p.extraIconOf("笔记/a.md"), "📗", "adopted straight from disk, no index needed");
    h.eq(p.config.dirty, false, "settled");
    await h.teardown(p);
  });

  // -------------------------------------------------------------- C. adoption
  await t("C1 an external note WITHOUT a slot does not blank that slot", async () => {
    const env = fresh(h.noteText(N0));
    const v = env.app.vault;
    const p = await h.boot(bindings, env, obsidian);
    const poor = h.noteText({ orderEditor: N1.orderEditor });
    v.put(CONFIG_NOTE, poor, { stripped: false });
    v.trigger("modify", v.getFileByPath(CONFIG_NOTE));
    await h.sleep(600);
    h.eq(p.settings.favorites, ["a.md"], "host settings survive");
    h.eq(p.settings.hideRules, ["attachments"], "hide rules survive");
    h.eq(p.config.data.host, N0.host, "host slot kept in memory");
    h.eq(p.config.data.branchNote, N0.branchNote, "branchNote kept");
    h.eq(p.config.data.orderEditor, N1.orderEditor, "the slot the note does carry is adopted");
    h.eq(
      p.settings.icons,
      { 笔记: "🏢", "笔记/a.md": "📗", 项目: "💻", "项目/b.md": "📙", "项目/c.md": "📘", 归档: "🔧" },
      "icon map follows the adopted tree"
    );
    h.eq(h.readNote(env), poor, "nothing written back");
    await h.teardown(p);
  });

  // -------------------------------------------------------- D. config watch
  await t("D1 the note arrives after an absent boot (watcher silent): the poll adopts it", async () => {
    const env = fresh(null);
    env.setPluginData(LEGACY);
    const v = env.app.vault;
    const p = await h.boot(bindings, env, obsidian);
    v.put(CONFIG_NOTE, h.noteText(N0), { stripped: false });
    h.eq(p.config.missingAtBoot, true, "pending before the poll");
    await p.__cfgCheckNow(true);
    h.eq(p.config.missingAtBoot, false, "adopted on first sighting");
    h.eq(p.settings.favorites, ["a.md"], "settings from the note");
    h.eq(p.order.store.get("/"), rootOrder(T0), "order from the note");
    h.clearLogs();
    await p.__cfgCheckNow(true);
    h.eq(h.logs.log.filter((l) => l.includes("config note changed on disk")).length, 0, "a later poll with no change adopts nothing");
    h.eq(h.readNote(env), h.noteText(N0), "note untouched");
    await h.teardown(p);
  });

  const damaged = () => h.noteText(N0).slice(0, Math.floor(FULL * 0.6));

  await t("D2 unreadable at boot, readable later: the poll picks it up", async () => {
    const env = fresh(damaged());
    const v = env.app.vault;
    const p = await h.boot(bindings, env, obsidian);
    h.eq(p.config.unreadable, true, "booted unreadable");
    v.put(CONFIG_NOTE, h.noteText(N1), { stripped: false });
    await p.__cfgCheckNow(true);
    h.eq(p.config.unreadable, false, "flag cleared");
    h.eq(p.settings.favorites, ["b.md"], "settings adopted");
    await h.teardown(p);
  });

  await t("D3 the note's create event adopts it too", async () => {
    const env = fresh(null);
    const v = env.app.vault;
    const p = await h.boot(bindings, env, obsidian);
    h.eq(v.listeners("create").some((fn) => String(fn).includes("__onConfigNoteModify")), true, "create is wired to the adoption");
    v.put(CONFIG_NOTE, h.noteText(N0), { stripped: false });
    v.trigger("create", v.getFileByPath(CONFIG_NOTE));
    await h.sleep(600);
    h.eq(p.config.missingAtBoot, false, "adopted");
    h.eq(p.settings.favorites, ["a.md"], "settings adopted");
    await h.teardown(p);
  });

  await t("D4 regression: a changed stat is still adopted by the poll", async () => {
    const env = fresh(h.noteText(N0));
    const v = env.app.vault;
    const p = await h.boot(bindings, env, obsidian);
    v.put(CONFIG_NOTE, h.noteText(N1), { stripped: false });
    await p.__cfgCheckNow(true);
    h.eq(p.settings.favorites, ["b.md"], "remote change adopted");
    h.eq(p.extraIconOf("笔记/a.md"), "📗", "remote icon adopted");
    await h.teardown(p);
  });

  await t("D5 the 'unreadable note' warning is delayed, and silent once the note recovered", async () => {
    const env = fresh(damaged());
    const v = env.app.vault;
    const p = await h.boot(bindings, env, obsidian);
    env.app.workspace.layoutReady();
    h.eq(h.notices.length, 0, "nothing shown at startup");
    h.ok(p.__cfgNoticeTimer, "the warning is armed for +20s, not fired at once");
    v.put(CONFIG_NOTE, h.noteText(N0), { stripped: false });
    await p.__cfgCheckNow(true);
    p.__warnUnreadableConfig(); // what the armed timer would run
    h.eq(h.notices.length, 0, "recovered in time → the armed warning shows nothing");
    await h.teardown(p);
    h.ok(!p.__cfgNoticeTimer, "timer cleared on unload");
  });

  await t("D5b still unreadable 20s later → one clear warning, file still untouched", async () => {
    const env = fresh(damaged());
    const v = env.app.vault;
    const before = h.readNote(env);
    const p = await h.boot(bindings, env, obsidian);
    p.__warnUnreadableConfig();
    h.eq(h.notices.length, 1, "one warning");
    h.ok(
      h.notices[0] && h.notices[0].msg.includes("无法解析"),
      "names the problem: " + (h.notices[0] ? h.notices[0].msg.slice(0, 48) + "…" : "(none)")
    );
    h.eq(h.readNote(env), before, "file untouched");
    await h.teardown(p);
    p.__warnUnreadableConfig();
    h.eq(h.notices.length, 1, "silent after unload");
  });

  return true;
}

main()
  .then(() => h.finish("test-config"))
  .catch((e) => {
    h.out("TEST CRASH: " + (e && e.stack ? e.stack : e));
    h.out(h.logs.error.join("\n"));
    process.exit(2);
  });
