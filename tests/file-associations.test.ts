import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { listViewers } from "../src/chrome/viewer/registry";
import { registerImageViewer } from "../src/chrome/viewer/image-viewer";
import { registerHwpViewer } from "../src/chrome/viewer/hwp-viewer";
import { registerSqliteViewer } from "../src/chrome/viewer/sqlite-viewer";
import { registerEpubViewer } from "../src/chrome/viewer/epub-viewer";
import { activateExtensions } from "../src/extensions";
import { IMAGE_EXTENSIONS, EDITABLE_TEXT_EXTENSIONS } from "../src/sidebar/explorer/file-icons";

// macOS Finder only lists mermark in "다음으로 열기" for extensions declared in
// the bundle's Info.plist (tauri.conf.json -> bundle.fileAssociations ->
// CFBundleDocumentTypes). The frontend decides what it can open (the viewer
// registry + the editor's text extensions); this test is the rule that keeps the
// two lists from drifting: a viewer gained without an association (or an
// association with nothing behind it) fails here instead of silently being
// missing from / lying in Finder's Open With menu.
//
// The registrations below mirror main.ts's boot block (image/hwp/sqlite/epub
// built-ins + activateExtensions()). A NEW built-in viewer must be added here
// too — and its extensions to tauri.conf.json.

interface Association {
  ext: string[];
  name: string;
  role?: string;
  rank?: string;
}

function conf(): { bundle: { fileAssociations: Association[] } } {
  return JSON.parse(readFileSync("src-tauri/tauri.conf.json", "utf8"));
}

function frontendOpenableExtensions(): Set<string> {
  registerImageViewer([...IMAGE_EXTENSIONS]);
  registerHwpViewer();
  registerSqliteViewer();
  registerEpubViewer({ setTocOverride: () => {} });
  activateExtensions();
  const all = new Set<string>(EDITABLE_TEXT_EXTENSIONS);
  for (const v of listViewers()) for (const e of v.extensions) all.add(e);
  return all;
}

describe("tauri.conf.json bundle.fileAssociations", () => {
  const assoc = conf().bundle.fileAssociations ?? [];
  const declared = assoc.flatMap((a) => a.ext);

  it("declares exactly the extensions the frontend can open (no more, no fewer)", () => {
    const open = frontendOpenableExtensions();
    const declaredSet = new Set(declared);
    const missing = [...open].filter((e) => !declaredSet.has(e)).sort();
    const extra = [...declaredSet].filter((e) => !open.has(e)).sort();
    expect({ missing, extra }).toEqual({ missing: [], extra: [] });
  });

  it("lists no extension twice (two entries would fight over one handler)", () => {
    expect(declared.filter((e, i) => declared.indexOf(e) !== i)).toEqual([]);
  });

  it("uses canonical extensions (lowercase, no leading dot) like the viewer registry", () => {
    expect(declared.filter((e) => e !== e.toLowerCase() || e.startsWith("."))).toEqual([]);
  });

  it("only markdown claims Default rank; everything else is Alternate (never steals Preview/Numbers/TextEdit)", () => {
    const defaults = assoc.filter((a) => a.rank === "Default").flatMap((a) => a.ext);
    expect(defaults).toEqual(["md"]);
    for (const a of assoc) if (!a.ext.includes("md")) expect(a.rank).toBe("Alternate");
  });
});
