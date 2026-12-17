"use strict";
// Pulls files out of an asar archive without the asar package. An archive is a
// pickle header (its size at offset 4), the JSON directory (its length at
// offset 12) and then the file data.
//
//   node tests/asar-extract.js <archive> --list [nameRegex]     list entries
//   node tests/asar-extract.js <archive> --out <dir> [nameRegex] extract them
//
// require("./asar-extract"): readEntry(archive, name) → Buffer of one entry.
const fs = require("fs");
const path = require("path");

function openArchive(archive) {
  const buf = fs.readFileSync(archive);
  const headerSize = buf.readUInt32LE(4);
  const jsonLen = buf.readUInt32LE(12);
  return {
    buf,
    dataStart: 8 + headerSize,
    header: JSON.parse(buf.slice(16, 16 + jsonLen).toString("utf8")),
  };
}

function readEntry(archive, name) {
  const { buf, dataStart, header } = openArchive(archive);
  let entry = header;
  for (const part of name.split("/")) entry = entry && entry.files && entry.files[part];
  if (!entry || entry.files || entry.unpacked || entry.link !== undefined)
    throw new Error("not a packed file of the archive: " + name);
  const start = dataStart + Number(entry.offset);
  return buf.slice(start, start + entry.size);
}

function list(archive) {
  const { header } = openArchive(archive);
  const rows = [];
  const walk = (node, prefix) => {
    for (const [name, entry] of Object.entries(node.files || {})) {
      const full = prefix ? prefix + "/" + name : name;
      if (entry.files) walk(entry, full);
      else rows.push({ name: full, size: entry.size, unpacked: !!entry.unpacked });
    }
  };
  walk(header, "");
  return rows;
}

function extract(archive, outDir, nameRe) {
  const { buf, dataStart, header } = openArchive(archive);
  let n = 0;
  const walk = (node, prefix) => {
    for (const [name, entry] of Object.entries(node.files || {})) {
      const full = prefix ? prefix + "/" + name : name;
      if (entry.files) {
        walk(entry, full);
        continue;
      }
      if (entry.unpacked || entry.link !== undefined) continue;
      if (nameRe && !nameRe.test(full)) continue;
      const start = dataStart + Number(entry.offset);
      const out = path.join(outDir, full);
      fs.mkdirSync(path.dirname(out), { recursive: true });
      fs.writeFileSync(out, buf.slice(start, start + entry.size));
      n++;
      console.log(full + "\t" + entry.size);
    }
  };
  fs.mkdirSync(outDir, { recursive: true });
  walk(header, "");
  return n;
}

// Where the installed Obsidian keeps its archive; OBSIDIAN_ASAR names another.
function findAsar() {
  const known = process.env.OBSIDIAN_ASAR
    ? [process.env.OBSIDIAN_ASAR]
    : {
        win32: [
          path.join(process.env.ProgramFiles || "C:\\Program Files", "Obsidian", "resources", "obsidian.asar"),
          path.join(process.env.LOCALAPPDATA || "", "Programs", "Obsidian", "resources", "obsidian.asar"),
        ],
        darwin: ["/Applications/Obsidian.app/Contents/Resources/obsidian.asar"],
        linux: ["/opt/Obsidian/resources/obsidian.asar", "/usr/lib/obsidian/resources/obsidian.asar"],
      }[process.platform] || [];
  return known.find((p) => p && fs.existsSync(p)) || null;
}

// Obsidian's app.js at `dest`: unpacked from the installation when it is not
// there yet. It is Obsidian's own code, so it stays local.
function unpackAppJs(dest) {
  if (fs.existsSync(dest)) return dest;
  const archive = findAsar();
  if (!archive) throw new Error("obsidian.asar not found — install Obsidian or set OBSIDIAN_ASAR");
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.writeFileSync(dest, readEntry(archive, "app.js"));
  return dest;
}

module.exports = { readEntry, list, extract, findAsar, unpackAppJs };

if (require.main === module) {
  const [archive, mode, target, nameRe] = process.argv.slice(2);
  if (!archive || (mode !== "--list" && mode !== "--out") || (mode === "--out" && !target)) {
    console.error(
      "usage: node tests/asar-extract.js <archive> --list [nameRegex]\n" +
        "       node tests/asar-extract.js <archive> --out <dir> [nameRegex]"
    );
    process.exit(2);
  }
  const pattern = mode === "--list" ? target : nameRe;
  const re = pattern ? new RegExp(pattern) : null;
  if (mode === "--list") {
    const rows = list(archive).filter((r) => !re || re.test(r.name));
    for (const r of rows) console.log(r.name + "\t" + r.size + (r.unpacked ? "\tunpacked" : ""));
    console.log(rows.length + " entr" + (rows.length === 1 ? "y" : "ies"));
  } else {
    console.log("extracted " + extract(archive, target, re) + " file(s) to " + target);
  }
}
