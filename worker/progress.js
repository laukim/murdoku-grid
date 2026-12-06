import { normalizeMarks } from "./layouts.js";

/**
 * Per-account solve marks and ships for one saved puzzle.
 * This table is never the shared layout row. A guest's ships are
 * ships_json. Walls, objects, and the title stay on layouts.
 */
export async function ensureProgressSchema(db) {
  await db.prepare(`CREATE TABLE IF NOT EXISTS solve_progress (
    user_sub TEXT NOT NULL,
    layout_id TEXT NOT NULL,
    marks_json TEXT NOT NULL DEFAULT '[]',
    ships_json TEXT NOT NULL DEFAULT '[]',
    updated_at TEXT NOT NULL,
    PRIMARY KEY (user_sub, layout_id)
  )`).run();
  const info = await db.prepare("PRAGMA table_info(solve_progress)").all();
  const names = new Set((info.results || []).map((column) => column.name));
  if (!names.has("ships_json")) {
    await db.prepare(
      "ALTER TABLE solve_progress ADD COLUMN ships_json TEXT NOT NULL DEFAULT '[]'",
    ).run();
  }
  await db.prepare(
    "CREATE INDEX IF NOT EXISTS solve_progress_by_layout ON solve_progress (layout_id)",
  ).run();
}

export function normalizeProgressBody(body, layout) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { ok: false, error: "Invalid body" };
  }
  if (!Array.isArray(body.marks)) return { ok: false, error: "Marks must be an array" };
  const marks = normalizeMarks(body.marks, layout.width, layout.height, layout.characters.length);
  if (!marks.ok) return marks;
  const ships = normalizeShips(body.ships, layout.width, layout.height);
  if (!ships.ok) return ships;
  return { ok: true, value: { marks: marks.value, ships: ships.value } };
}

function normalizeShips(raw, width, height) {
  if (raw == null) return { ok: true, value: [] };
  if (!Array.isArray(raw)) return { ok: false, error: "Ships must be an array" };
  if (raw.length > width * height) return { ok: false, error: "Too many ships" };

  const byCell = new Map();
  for (const item of raw) {
    if (!item || typeof item !== "object" || Array.isArray(item)) {
      return { ok: false, error: "Invalid ship" };
    }
    if (!Number.isInteger(item.r) || !Number.isInteger(item.c)) {
      return { ok: false, error: "Invalid ship cell" };
    }
    if (item.r < 0 || item.c < 0 || item.r >= height || item.c >= width) {
      return { ok: false, error: "Ship is outside the grid" };
    }
    if (item.id !== "ship") return { ok: false, error: "Invalid ship" };
    byCell.set(`${item.r},${item.c}`, { r: item.r, c: item.c, id: "ship" });
  }
  return {
    ok: true,
    value: [...byCell.values()].sort((a, b) => a.r - b.r || a.c - b.c),
  };
}

export async function readSolveProgress(db, userSub, layoutId) {
  const layout = await layoutSize(db, layoutId);
  if (!layout) return { missing: true };
  const row = await db.prepare(
    "SELECT marks_json, ships_json, updated_at FROM solve_progress WHERE user_sub = ? AND layout_id = ?",
  ).bind(userSub, layoutId).first();
  if (!row) return { missing: false, progress: null };
  return {
    missing: false,
    progress: {
      marks: parseJsonArray(row.marks_json),
      ships: parseJsonArray(row.ships_json),
      updated_at: row.updated_at,
    },
  };
}

export async function saveSolveProgress(db, userSub, layoutId, body, now) {
  const layout = await layoutSize(db, layoutId);
  if (!layout) return { ok: false, status: 404, error: "Not found" };
  const parsed = normalizeProgressBody(body, layout);
  if (!parsed.ok) return { ok: false, status: 400, error: parsed.error };
  await db.prepare(
    `INSERT INTO solve_progress (user_sub, layout_id, marks_json, ships_json, updated_at)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(user_sub, layout_id) DO UPDATE SET
       marks_json = excluded.marks_json,
       ships_json = excluded.ships_json,
       updated_at = excluded.updated_at`,
  ).bind(
    userSub,
    layoutId,
    JSON.stringify(parsed.value.marks),
    JSON.stringify(parsed.value.ships),
    now,
  ).run();
  const stored = await readSolveProgress(db, userSub, layoutId);
  return { ok: true, progress: stored.progress };
}

export async function clearSolveProgress(db, userSub, layoutId) {
  const layout = await layoutSize(db, layoutId);
  if (!layout) return false;
  await db.prepare(
    "DELETE FROM solve_progress WHERE user_sub = ? AND layout_id = ?",
  ).bind(userSub, layoutId).run();
  return true;
}

function parseJsonArray(raw) {
  try {
    const value = JSON.parse(raw || "[]");
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
}

async function layoutSize(db, layoutId) {
  const row = await db.prepare(
    "SELECT width, height, characters_json FROM layouts WHERE id = ?",
  ).bind(layoutId).first();
  if (!row) return null;
  let characters = [];
  try {
    characters = JSON.parse(row.characters_json || "[]");
  } catch {
    characters = [];
  }
  if (!Array.isArray(characters)) characters = [];
  return { width: row.width, height: row.height, characters };
}
