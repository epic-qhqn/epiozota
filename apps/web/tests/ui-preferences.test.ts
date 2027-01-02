import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import {
  AZOTA_PALETTES,
  DEFAULT_UI_PREFERENCES,
  hexToRgbTuple,
  normalizeUiPreferences,
  resolveThemeMode,
} from "../src/lib/ui/preferences.ts";

test("AZOTA_PALETTES exposes 8 valid palettes matching Azota real", () => {
  assert.equal(AZOTA_PALETTES.length, 8);
  const ids = new Set(AZOTA_PALETTES.map((p) => p.id));
  assert.equal(ids.size, 8);
  for (const p of AZOTA_PALETTES) {
    assert.match(p.hex, /^#[0-9a-f]{6}$/i);
    assert.match(p.accentLight, /^#[0-9a-f]{6}$/i);
    assert.match(p.railLight, /^#[0-9a-f]{6}$/i);
    assert.match(p.railDark, /^#[0-9a-f]{6}$/i);
    assert.ok(p.label.length > 0);
  }
});

test("normalizeUiPreferences falls back safely on invalid or missing input", () => {
  assert.deepEqual(normalizeUiPreferences(null), DEFAULT_UI_PREFERENCES);
  assert.deepEqual(normalizeUiPreferences("bad"), DEFAULT_UI_PREFERENCES);
  assert.deepEqual(
    normalizeUiPreferences({
      theme: "neon",
      accent: "#123456",
      navPosition: "floating",
      sidebarCollapsed: "yes",
      density: "ultra",
      fontSize: "huge",
      border: "none",
      contrast: "max",
      width: "tiny",
      festive: 1,
    }),
    DEFAULT_UI_PREFERENCES
  );
});

test("normalizeUiPreferences preserves valid fields", () => {
  const got = normalizeUiPreferences({
    theme: "light",
    accent: "#2563EB",
    navPosition: "right-rail",
    sidebarCollapsed: true,
    density: "compact",
    fontSize: "xl",
    border: "strong",
    contrast: "high",
    width: "full",
    festive: true,
  });
  assert.deepEqual(got, {
    theme: "light",
    accent: "#2563eb",
    navPosition: "right-rail",
    sidebarCollapsed: true,
    density: "compact",
    fontSize: "xl",
    border: "strong",
    contrast: "high",
    width: "full",
    festive: true,
  });
});

test("hexToRgbTuple and resolveThemeMode behave predictably", () => {
  assert.equal(hexToRgbTuple("#2563eb"), "37 99 235");
  assert.equal(hexToRgbTuple("invalid"), "124 58 237");
  assert.equal(resolveThemeMode("system", true), "light");
  assert.equal(resolveThemeMode("system", false), "dark");
  assert.equal(resolveThemeMode("light", false), "light");
  assert.equal(resolveThemeMode("dark", true), "dark");
});

test("SQLite migration adds users.ui_preferences_json column", async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "epio-prefs-"));
  const prev = process.env.EPIOZOTA_DATA_DIR;
  process.env.EPIOZOTA_DATA_DIR = tmpDir;
  try {
    const mod = await import(`../src/lib/db/sqlite.ts?t=${Date.now()}`);
    const db = mod.getDb();
    const cols = db.prepare("PRAGMA table_info(users)").all() as { name: string }[];
    assert.ok(cols.some((c) => c.name === "ui_preferences_json"));
    const admin = db.prepare("SELECT id FROM users WHERE is_admin = 1 LIMIT 1").get() as { id: string };
    assert.ok(admin?.id);
    const payload = JSON.stringify({ theme: "light", navPosition: "right-rail", density: "compact" });
    db.prepare("UPDATE users SET ui_preferences_json = ? WHERE id = ?").run(payload, admin.id);
    const row = db.prepare("SELECT ui_preferences_json FROM users WHERE id = ?").get(admin.id) as {
      ui_preferences_json: string;
    };
    const normalized = normalizeUiPreferences(JSON.parse(row.ui_preferences_json));
    assert.equal(normalized.theme, "light");
    assert.equal(normalized.navPosition, "right-rail");
    assert.equal(normalized.density, "compact");
    assert.equal(normalized.fontSize, "md");
  } finally {
    if (prev === undefined) delete process.env.EPIOZOTA_DATA_DIR;
    else process.env.EPIOZOTA_DATA_DIR = prev;
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    } catch {
      // ignore temp lock on Windows
    }
  }
});
