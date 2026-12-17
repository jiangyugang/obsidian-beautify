"use strict";
// Test harness: loads the plugin's main.js (the only source there is) with a
// mocked `obsidian` module and an in-memory vault, and exposes the file's
// top-level bindings. Mocks verify LOGIC only — anything about Obsidian's real
// API has to be checked against obsidian.asar (see test-cm6-deco.js for that).
const fs = require("fs");
const path = require("path");

// The plugin under test: this repository's main.js, or the folder named by
// BEAUTIFY_PLUGIN_DIR — the deployed plugin, while its main.js is being edited.
const PLUGIN_DIR = process.env.BEAUTIFY_PLUGIN_DIR || path.join(__dirname, "..");
// Obsidian's app.js, unpacked from the local installation into tests/.asar/
// (not committed) unless OBSIDIAN_APP_JS points at one.
const ASAR_APP_JS = process.env.OBSIDIAN_APP_JS || path.join(__dirname, ".asar", "app.js");
const CONFIG_NOTE = "Beautify.md";

// ---------- tiny assertions ----------
// The plugin's own console output is captured separately so it never mixes
// with assertion output; tests print through out() and read logs.{log,warn,error}.
const logs = { log: [], warn: [], error: [] };
const raw = {};
for (const k of ["log", "warn", "error"]) {
  raw[k] = console[k].bind(console);
  console[k] = (...a) => {
    logs[k].push(a.map((x) => (x instanceof Error ? x.stack || String(x) : typeof x === "string" ? x : String(x))).join(" "));
  };
}
const out = (...a) => raw.log(...a);
const clearLogs = () => {
  logs.log.length = logs.warn.length = logs.error.length = 0;
};

let passed = 0;
let failed = 0;
const failures = [];
function ok(cond, label, extra) {
  if (cond) {
    passed++;
    return true;
  }
  failed++;
  failures.push(label + (extra !== undefined ? "  →  " + String(extra) : ""));
  out("  ✗ " + label + (extra !== undefined ? "  →  " + String(extra) : ""));
  return false;
}
function eq(actual, expected, label) {
  const a = typeof actual === "string" ? actual : JSON.stringify(actual);
  const e = typeof expected === "string" ? expected : JSON.stringify(expected);
  return ok(a === e, label, a === e ? undefined : "got " + a + ", expected " + e);
}
// eq() for long values: a failure reports where the two serializations first
// differ instead of printing both.
function same(actual, expected, label) {
  const a = typeof actual === "string" ? actual : JSON.stringify(actual);
  const e = typeof expected === "string" ? expected : JSON.stringify(expected);
  if (a === e) return ok(true, label);
  let i = 0;
  while (i < a.length && i < e.length && a[i] === e[i]) i++;
  const around = (s) => JSON.stringify(s.slice(Math.max(0, i - 40), i + 60));
  return ok(false, label, "first difference at " + i + ": got " + around(a) + ", expected " + around(e));
}
function summary(name) {
  out(
    (failed ? "❌" : "✅") + " " + name + ": " + passed + " passed, " + failed + " failed"
  );
  if (failed) for (const f of failures) out("     - " + f);
  return failed === 0;
}
function finish(name, okSoFar) {
  const good = summary(name);
  process.exit(okSoFar === false || !good ? 1 : 0);
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------- DOM stubs (only what onload/onunload and the diag touch) ----------
function makeEl(tag) {
  const el = {
    tagName: String(tag || "div").toUpperCase(),
    nodeType: 1,
    children: [],
    style: {},
    isConnected: true,
    className: "",
    textContent: "",
    parent: null,
    __l: {},
    win: null,
  };
  const set = new Set();
  el.classList = {
    add(...c) {
      c.forEach((x) => set.add(x));
    },
    remove(...c) {
      c.forEach((x) => set.delete(x));
    },
    toggle(c, f) {
      if (f === undefined) f = !set.has(c);
      if (f) set.add(c);
      else set.delete(c);
      return f;
    },
    contains(c) {
      return set.has(c);
    },
  };
  el.addClass = el.classList.add;
  el.removeClass = el.classList.remove;
  el.hasClass = el.classList.contains;
  el.addClass = function (...c) {
    c.forEach((x) => set.add(x));
  };
  el.addEventListener = (n, f) => {
    (el.__l[n] = el.__l[n] || []).push(f);
  };
  el.removeEventListener = (n, f) => {
    el.__l[n] = (el.__l[n] || []).filter((x) => x !== f);
  };
  el.fire = (n, ev) => {
    // handlers run with the element as `this`, as the browser does; a test
    // that passes its own event still gets the methods a DOM event carries
    const e = ev || {};
    if (typeof e.preventDefault !== "function") e.preventDefault = () => {};
    if (typeof e.stopPropagation !== "function") e.stopPropagation = () => {};
    for (const f of [...(el.__l[n] || [])]) f.call(el, e);
  };
  el.listenerCount = (n) => (el.__l[n] || []).length;
  el.setAttribute = () => {};
  el.getAttribute = () => null;
  el.empty = () => {
    el.children = [];
  };
  el.remove = () => {
    el.isConnected = false;
  };
  el.setText = (t) => {
    el.textContent = String(t);
  };
  el.createEl = (t, o) => {
    const c = makeEl(t);
    if (o && o.cls) c.className = o.cls;
    if (o && o.text) c.textContent = o.text;
    if (o && o.attr) for (const k of Object.keys(o.attr)) c.setAttribute(k, o.attr[k]);
    c.win = el.win;
    el.children.push(c);
    c.parent = el;
    return c;
  };
  el.createDiv = (o) => el.createEl("div", o);
  el.createSpan = (o) => el.createEl("span", o);
  el.querySelector = () => null;
  el.querySelectorAll = () => [];
  el.contains = (x) => el.children.includes(x);
  el.insertBefore = (n) => {
    el.children.push(n);
    return n;
  };
  el.appendChild = (n) => {
    el.children.push(n);
    return n;
  };
  el.getClientRects = () => [];
  el.getBoundingClientRect = () => ({ top: 0, left: 0, right: 0, bottom: 0, width: 0, height: 0 });
  return el;
}
function installGlobals() {
  if (global.__bnTestGlobals) return;
  global.__bnTestGlobals = true;
  const doc = makeEl("html");
  doc.body = makeEl("body");
  doc.win = null;
  global.document = doc;
  global.window = {
    setInterval,
    clearInterval,
    setTimeout,
    clearTimeout,
    requestAnimationFrame: (f) => setTimeout(f, 0),
    cancelAnimationFrame: (id) => clearTimeout(id),
    focus() {},
  };
  global.HTMLElement = class {};
  global.Element = class {};
  global.Node = class {};
  global.MutationObserver = class {
    observe() {}
    disconnect() {}
  };
  global.ResizeObserver = class {
    observe() {}
    disconnect() {}
  };
}

// ---------- events ----------
class Emitter {
  constructor(label) {
    this.label = label;
    this.h = [];
    this.errors = [];
  }
  on(name, fn) {
    const h = { name, fn, emitter: this };
    this.h.push(h);
    return Object.assign({}, h, {
      offref: () => {
        this.h = this.h.filter((x) => x !== h);
      },
    });
  }
  off(name, fn) {
    this.h = this.h.filter((x) => !(x.name === name && x.fn === fn));
  }
  trigger(name, ...args) {
    for (const h of [...this.h])
      if (h.name === name) {
        try {
          h.fn(...args);
        } catch (e) {
          this.errors.push(e);
        }
      }
  }
  listeners(name) {
    return this.h.filter((x) => x.name === name).map((x) => x.fn);
  }
  count(name) {
    return this.listeners(name).length;
  }
}

// ---------- vault (in-memory, with mtime/size and BOM flags) ----------
const BOM = String.fromCharCode(0xfeff);
// Every Notice the plugin raises, in order (shared; tests clear it between cases).
const noticeLog = [];

function makeObsidianClasses() {
  class TFile {}
  class TFolder {}
  class Modal {
    constructor(app) {
      this.app = app;
      this.contentEl = makeEl("div");
      this.modalEl = makeEl("div");
      this.modalEl.addClass("modal");
      this.opened = false;
    }
    setTitle(t) {
      this.title = t;
    }
    open() {
      this.opened = true;
    }
    close() {
      if (this.onClose) this.onClose();
    }
  }
  class Setting {
    constructor(el) {
      this.containerEl = el || makeEl("div");
      this.controlEl = this.containerEl.createDiv();
      this.nameEl = this.containerEl.createDiv();
    }
    setName() {
      return this;
    }
    setDesc() {
      return this;
    }
    addToggle(f) {
      return f({ setValue() {}, onChange() {} });
    }
    addText(f) {
      return f({ setValue() {}, setPlaceholder() {}, onChange() {} });
    }
    addTextArea(f) {
      return f({ setValue() {}, setPlaceholder() {}, onChange() {} });
    }
    addDropdown(f) {
      const d = { addOption() {}, setValue() {}, onChange() {} };
      return f(d);
    }
    addButton(f) {
      const b = { setButtonText() {}, setCta() {}, setWarning() {}, setDestructive() {}, onClick() {} };
      return f(b);
    }
  }
  return {
    TFile,
    TFolder,
    MarkdownView: class MarkdownView {},
    ItemView: class ItemView {},
    Modal,
    PluginSettingTab: class PluginSettingTab {
      constructor(app, plugin) {
        this.app = app;
        this.plugin = plugin;
        this.containerEl = null;
      }
    },
    Setting,
    Menu: class Menu {
      addItem(f) {
        return f({ setTitle() {}, setIcon() {}, setSection() {}, onClick() {} });
      }
      showAtMouseEvent() {}
    },
    Notice: class Notice {
      constructor(msg, ms) {
        noticeLog.push({ msg: String(msg), ms });
      }
    },
    WorkspaceLeaf: class WorkspaceLeaf {
      setViewState() {}
    },
    normalizePath: (p) => p,
    getLanguage: () => "zh",
    setIcon() {},
    Platform: { isMobile: false, isDesktop: true },
    MarkdownRenderer: { render: async () => {} },
  };
}

// ONE set of classes for every environment and for the `obsidian` module the
// plugin sees — main.js is full of `instanceof obsidian.TFile`, which is only
// true when both sides come from the same definition.
const CLASSES = makeObsidianClasses();

// the version the plugin under test reports
function manifestVersion() {
  try {
    return JSON.parse(fs.readFileSync(path.join(PLUGIN_DIR, "manifest.json"), "utf8")).version;
  } catch (e) {
    return "0.0.0";
  }
}

function makeEnv() {
  const env = {};
  const classes = CLASSES;
  env.classes = classes;
  env.notices = noticeLog;
  const clock = { t: 1700000000000 };
  env.clock = clock;
  const now = () => (clock.t += 1000);

  // path -> entry; TFile objects by path; known folder paths
  const disk = new Map();
  const objs = new Map();
  const folders = new Set();
  const vault = new Emitter("vault");
  const root = new classes.TFolder();
  root.path = "/";
  root.name = "";
  root.children = [];
  root.isRoot = () => true;

  // path -> { data, bom, mtime, size, ctime, cacheStripped }
  // cacheStripped: true once vault.read() primed the cache (BOM removed);
  // an external write primes it with the raw text (asar: cachedRead just
  // returns the cache, vault.read strips a leading U+FEFF).
  const put = (p, data, opts = {}) => {
    const prev = disk.get(p);
    disk.set(p, {
      data,
      bom: data.charCodeAt(0) === 0xfeff,
      mtime: opts.mtime !== undefined ? opts.mtime : now(),
      size: data.length,
      ctime: prev ? prev.ctime : now(),
      cacheStripped: !!opts.stripped,
    });
    return fileObj(p);
  };
  vault.disk = disk;
  vault.folders = folders;
  vault.put = put; // seed / external write (no events unless asked)
  vault.now = now;
  vault.nextModifyError = null;
  const statsOf = (e) => ({ type: "file", size: e.size, mtime: e.mtime, ctime: e.ctime });
  const fileObj = (p) => {
    if (!disk.has(p)) {
      objs.delete(p);
      return null;
    }
    let f = objs.get(p);
    if (!f) {
      f = new classes.TFile();
      f.vault = vault;
      f.path = p;
      f.name = p.slice(p.lastIndexOf("/") + 1);
      f.basename = f.name.replace(/\.md$/i, "");
      f.extension = "md";
      objs.set(p, f);
    }
    const e = disk.get(p);
    f.stat = { mtime: e.mtime, size: e.size, ctime: e.ctime };
    return f;
  };
  const folderObj = (p) => {
    if (!folders.has(p)) return null;
    const f = new classes.TFolder();
    f.path = p;
    f.name = p.slice(p.lastIndexOf("/") + 1);
    f.children = [];
    f.isRoot = () => false;
    return f;
  };
  vault.getFileByPath = (p) => fileObj(p);
  vault.getAbstractFileByPath = (p) => (p === "/" || p === "" ? root : fileObj(p) || folderObj(p));
  vault.getFolderByPath = (p) => folderObj(p);
  vault.getRoot = () => root;
  vault.getMarkdownFiles = () => [...objs.keys()].filter((p) => /\.md$/i.test(p)).map(fileObj);
  vault.getName = () => "vault";
  vault.getConfig = () => undefined;
  vault.cachedRead = async (file) => {
    const e = disk.get(file.path);
    if (!e) throw new Error("missing " + file.path);
    return e.cacheStripped && e.bom ? e.data.slice(1) : e.data;
  };
  vault.read = async (file) => {
    let t = await vault.adapter.read(file.path);
    if (t.charCodeAt(0) === 65279) t = t.substring(1);
    const e = disk.get(file.path);
    if (e) e.cacheStripped = true;
    return t;
  };
  vault.modify = async (file, data) => {
    if (!disk.has(file.path)) throw new Error("File does not exist");
    if (vault.nextModifyError) {
      const e = vault.nextModifyError;
      vault.nextModifyError = null;
      throw e;
    }
    put(file.path, data, { stripped: true });
    vault.trigger("modify", fileObj(file.path));
  };
  vault.create = async (p, data) => {
    if (disk.has(p)) throw new Error("File already exists.");
    put(p, data);
    const f = fileObj(p);
    vault.trigger("create", f);
    return f;
  };
  vault.createFolder = async (p) => folders.add(p);
  vault.process = async (file, fn) => {
    const e = disk.get(file.path);
    const next = fn(e.data);
    await vault.modify(file, next);
  };
  vault.trash = (p) => {
    disk.delete(p);
    objs.delete(p);
    vault.trigger("delete", null);
  };
  vault.adapter = {
    exists: async (p) => disk.has(p),
    read: async (p) => {
      const e = disk.get(p);
      if (!e) throw Object.assign(new Error("ENOENT"), { code: "ENOENT" });
      return e.data;
    },
    write: async (p, data) => {
      put(p, data);
    },
    stat: async (p) => (disk.has(p) ? statsOf(disk.get(p)) : null),
  };

  const workspace = new Emitter("workspace");
  workspace.leaves = [];
  workspace.ready = [];
  workspace.isLayoutReady = false;
  workspace.getLeavesOfType = (type) => workspace.leaves.filter((l) => l.type === type);
  workspace.iterateAllLeaves = (fn) => workspace.leaves.forEach(fn);
  workspace.onLayoutReady = (fn) => {
    if (workspace.isLayoutReady) fn();
    else workspace.ready.push(fn);
  };
  workspace.layoutReady = () => {
    workspace.isLayoutReady = true;
    for (const fn of workspace.ready.splice(0)) fn();
  };
  workspace.getActiveFile = () => null;
  workspace.getActiveViewOfType = () => null;
  workspace.getLeftLeaf = () => null;

  const metadataCache = Object.assign(new Emitter("metadataCache"), {
    getFileCache: () => null,
    getFirstLinkpathDest: () => null,
    unresolvedLinks: {},
  });
  const fileManager = {
    renameFile: async (file, to) => {
      const e = disk.get(file.path);
      disk.delete(file.path);
      objs.delete(file.path);
      disk.set(to, e);
      objs.set(to, file);
      file.path = to;
      file.name = to.slice(to.lastIndexOf("/") + 1);
    },
    trashFile: async () => {},
    processFrontMatter: async () => {},
    generateMarkdownLink: () => "[x](x.md)",
  };
  env.app = {
    vault,
    workspace,
    metadataCache,
    fileManager,
    plugins: { plugins: {} },
    commands: { commands: {}, executeCommandById: () => false },
  };
  env.manifest = {
    id: "beautify",
    name: "Beautify",
    version: manifestVersion(),
    dir: ".obsidian/plugins/beautify",
  };
  env.pluginData = null;
  // what plugin.loadData() (the old data.json) returns in this vault
  env.setPluginData = (data) => {
    env.app.__pluginData = data;
  };
  env.loadDataCalls = () => env.app.__loadDataCalls || 0;
  return env;
}

// ---------- loading the deployed main.js ----------
const BINDINGS =
  "ConfigNote, OrderStore, OrderCore, BeautifyPlugin, BeautifySettingsTab, enqueueConfigFlush, scheduleConfigRetry, " +
  "parseJsonBlock, replaceJsonBlock, jsonBlockIsClosed, stripBom, DIAG_RETRY_MS, HOST_DEFAULTS, CONFIG_NOTE, " +
  "bnTaskDateEditorExtension, taskDateHideRanges, taskDateHideRangesInText, parseTaskLine, serializeTaskLine, scanTasks, " +
  "explorerViews, bnMapsFromTree, bnTreeFromMaps, indexAfterFolderRename, indexAfterItemRename, movedNames, insertedNames, " +
  "mergedOrder, bnParseHeadings, bnHeadingText, BN_OUTLINE_KEY, I18N_ZH, BranchError";

function loadBindings(cm6) {
  installGlobals();
  const classes = CLASSES;
  const obsidian = Object.assign({}, classes, {
    Plugin: class Plugin {
      constructor(app, manifest) {
        this.app = app;
        this.manifest = manifest;
        this.regs = [];
        this.events = [];
        this.intervals = [];
      }
      register(fn) {
        this.regs.push(fn);
      }
      registerEvent(ref) {
        this.events.push(ref);
        return ref;
      }
      registerDomEvent() {}
      registerInterval(id) {
        this.intervals.push(id);
        return id;
      }
      registerEditorExtension() {}
      registerMarkdownPostProcessor() {}
      registerMarkdownCodeBlockProcessor() {}
      registerView() {}
      addCommand(def) {
        return def;
      }
      addRibbonIcon() {
        return null;
      }
      addSettingTab() {}
      addStatusBarItem() {
        return makeEl("div");
      }
      async loadData() {
        this.app.__loadDataCalls = (this.app.__loadDataCalls || 0) + 1;
        return this.app.__pluginData || null;
      }
      // what Obsidian's Component.unload does with the registrations
      unload() {
        for (const id of this.intervals) clearInterval(id);
        this.intervals = [];
        for (const e of this.events) if (e && e.emitter) e.emitter.off(e.name, e.fn);
        this.events = [];
        for (const fn of this.regs) {
          try {
            fn();
          } catch (e) {
            logs.error.push(String(e));
          }
        }
        this.regs = [];
      }
    },
  });
  const src = fs.readFileSync(path.join(PLUGIN_DIR, "main.js"), "utf8");
  const requireShim = (id) => {
    if (id === "obsidian") return obsidian;
    if (id === "@codemirror/view") {
      if (cm6) return cm6;
      const e = new Error("Cannot find module '@codemirror/view'");
      e.code = "MODULE_NOT_FOUND";
      throw e;
    }
    throw new Error("unexpected require: " + id);
  };
  const mod = { exports: {} };
  // only names the file really declares — lets the same suite run against an
  // older main.js to show which assertions it fails there
  const declared = BINDINGS.split(",")
    .map((s) => s.trim())
    .filter((name) =>
      new RegExp("(?:^|[\\s;,{])(?:const|let|var|class|function)\\s+" + name + "(?![\\w$])", "m").test(src)
    );
  const factory = new Function(
    "require",
    "module",
    "exports",
    src + "\n;return {" + declared.join(",") + "};"
  );
  const bindings = factory(requireShim, mod, mod.exports);
  return { bindings, obsidian };
}

// A plugin instance wired to `env` (constructor only — onload is up to the test).
function makePlugin(bindings, env, obsidian) {
  const p = new bindings.BeautifyPlugin(env.app, env.manifest);
  p.__obsidian = obsidian;
  return p;
}

async function boot(bindings, env, obsidian) {
  const p = makePlugin(bindings, env, obsidian);
  await p.onload();
  // onload returns before the config watch's priming stat/adoption settles
  await sleep(15);
  return p;
}

// onunload + the framework's registration cleanup (what disabling does).
async function teardown(plugin) {
  try {
    await plugin.onunload();
  } catch (e) {
    logs.error.push("teardown onunload threw: " + (e && e.stack ? e.stack : e));
  }
  plugin.unload();
  await sleep(0);
}

// An explorer view as the explorer integration sees it: the method lives on
// the prototype, like the real FileExplorerView.
function makeExplorerView(env, win) {
  class FakeExplorerView {
    constructor() {
      const el = makeEl("div");
      el.win = win || global.window;
      this.containerEl = el;
      this.fileItems = {};
      this.sorts = 0;
    }
    getSortedFolderItems() {
      return [];
    }
    requestSort() {
      this.sorts++;
    }
  }
  return new FakeExplorerView();
}

// The note text exactly as the plugin writes it.
function noteText(json) {
  return (
    "本笔记由 Beautify 插件维护,存储插件配置;下方 json 块为机器生成,可随库在多设备间同步。\n\n```json\n" +
    JSON.stringify(json, null, 2) +
    "\n```\n"
  );
}
const readNote = (env) => env.app.vault.disk.get(CONFIG_NOTE).data;

// Obsidian's quit collector, verbatim from obsidian.asar 1.14.5 (class YT).
function makeQuitCollector() {
  return {
    promises: [],
    add(fn) {
      this.promises.push(fn());
    },
    addPromise(p) {
      this.promises.push(p);
    },
    isEmpty() {
      return 0 === this.promises.length;
    },
    promise() {
      return Promise.all(this.promises);
    },
  };
}

module.exports = {
  PLUGIN_DIR,
  ASAR_APP_JS,
  CONFIG_NOTE,
  BOM,
  ok,
  eq,
  same,
  summary,
  finish,
  sleep,
  out,
  logs,
  clearLogs,
  notices: noticeLog,
  clearNotices: () => {
    noticeLog.length = 0;
  },
  makeEl,
  makeEnv,
  loadBindings,
  makePlugin,
  boot,
  teardown,
  makeExplorerView,
  noteText,
  readNote,
  makeQuitCollector,
  get totals() {
    return { passed, failed, failures };
  },
};
