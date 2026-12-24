import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { LocalD1 } from "./local-d1.js";
import { SCHEMA_SQL } from "../worker/schema.js";
import { handleLayoutsRequest } from "../worker/layouts-api.js";
import { canUpdateAnyLayout, LIBRARY_EDITOR_EMAILS } from "../worker/library-editors.js";
import { issueSession, SESSION_COOKIE } from "../worker/session.js";
import worker from "../worker/index.js";

const SECRET = "test-session-secret-do-not-use-in-prod!!";
const KIM = "kim";
const OTHER = "other";
const MOCHO = "mocho";
const KIM_CASE = "kim-case";
const NEAR = "near";
const cookieCache = new Map();
const IDENTITIES = {
  [KIM]: { sub: "kim-sub", email: "kim.lau817@gmail.com" },
  [OTHER]: { sub: "other-sub", email: "other@example.com" },
  [MOCHO]: { sub: "mocho-sub", email: "mocholateio@gmail.com" },
  [KIM_CASE]: { sub: "kim-case-sub", email: "Kim.Lau817@gmail.com" },
  [NEAR]: { sub: "near-sub", email: "kim.lau817+extra@gmail.com" },
};

async function cookieHeader(key) {
  if (key == null) return "";
  const identity = IDENTITIES[key] || null;
  if (!identity) return `${SESSION_COOKIE}=${key}`;
  if (!cookieCache.has(key)) cookieCache.set(key, await issueSession(identity, SECRET));
  return `${SESSION_COOKIE}=${cookieCache.get(key)}`;
}

function clock(start = "2026-10-08T12:00:00.000Z") {
  let n = 0;
  const base = Date.parse(start);
  return () => new Date(base + n++ * 1000).toISOString();
}

function ids() {
  let n = 0;
  return () => `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}`;
}

function envWith(db) {
  return { DB: db, SESSION_SECRET: SECRET };
}

async function call(env, method, path, { key = KIM, body, deps } = {}) {
  const headers = new Headers();
  const cookie = await cookieHeader(key);
  if (cookie) headers.set("cookie", cookie);
  let payload;
  if (body !== undefined) {
    payload = JSON.stringify(body);
    headers.set("content-type", "application/json");
  }
  const request = new Request(`https://murdoku-grid.test${path}`, {
    method,
    headers,
    body: payload,
  });
  const response = await handleLayoutsRequest(request, env, deps);
  const text = await response.text();
  return { status: response.status, body: text ? JSON.parse(text) : null };
}

function sample(overrides = {}) {
  return {
    title: "Manor study",
    width: 4,
    height: 3,
    characters: ["Ana", "Ben", "V"],
    walls: ["h,0,0", "v,1,2"],
    objects: [{ r: 0, c: 1, id: "table" }],
    marks: [{ r: 2, c: 0, confirmed: null, blocked: false, pencil: [0, 2] }],
    ...overrides,
  };
}

const migration = readFileSync(new URL("../migrations/0001_layouts.sql", import.meta.url), "utf8");
assert.equal(migration, SCHEMA_SQL);

const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
for (const id of ["createBtn", "boardPaste", "convertPasteBtn", "importLayoutBtn", "importLayoutFile", "saveLayoutBtn", "updateLayoutBtn", "refreshLayoutsBtn", "layoutList", "signInBtn", "signOutBtn", "accountEmail", "furniturePicker", "obstaclePicker"]) {
  assert.match(html, new RegExp(`id="${id}"`));
}
assert.doesNotMatch(html, /id="layoutsPanel" hidden/);
assert.match(html, /id="layoutWrites" hidden/);
assert.doesNotMatch(html, /id="layoutSelect"/);
assert.doesNotMatch(html, /id="accessKey"/);
assert.doesNotMatch(html, /Sign in to see saved layouts/);
assert.match(html, /Sign in with Google/);
assert.match(html, /auto_select: false/);
assert.match(html, /\/api\/session\/logout/);
assert.match(html, /credentials: 'same-origin'/);
assert.match(html, /cache: 'no-store'/);
assert.match(html, /let signedIn = false/);
assert.doesNotMatch(html, /authorization = `Bearer/);
assert.doesNotMatch(html, /writeGoogleToken\(localStorage, token\)/);
const layoutsSource = readFileSync(new URL("../worker/layouts.js", import.meta.url), "utf8");
assert.doesNotMatch(layoutsSource, /LIMIT\s+\d+/);
assert.match(html, /data-mode="x"/);
assert.match(html, /data-mode="erase"/);
assert.match(html, /Room walls/);
assert.match(html, /class="page-columns"/);
assert.match(html, /function boardHeightBudget/);
assert.match(html, /viewportBudget/);
assert.match(html, /id="layoutTools" hidden/);
assert.match(html, /body class="view-only"/);
assert.match(html, /function canEditLayout/);
assert.match(html, /let canUpdateAny = false/);
assert.match(html, /canUpdateAny = session\.canUpdateAny === true/);
assert.match(html, /loadedLayoutMine \|\| canUpdateAny/);
assert.match(html, /!loadedLayoutMine && !canUpdateAny/);
assert.deepEqual(LIBRARY_EDITOR_EMAILS, [
  "mocholateio@gmail.com",
  "kim.lau817@gmail.com",
]);
assert.equal(canUpdateAnyLayout("  MOCHOLATEIO@gmail.com "), true);
assert.equal(canUpdateAnyLayout("kim.lau817@gmail.com"), true);
assert.equal(canUpdateAnyLayout("other@example.com"), false);
assert.equal(canUpdateAnyLayout("kim.lau817+extra@gmail.com"), false);
assert.equal(canUpdateAnyLayout(""), false);
assert.equal(canUpdateAnyLayout(null), false);
assert.match(html, /id="setupPanel" hidden/);
assert.match(html, /id="importPanel" hidden/);
assert.match(html, /els.setupPanel.hidden = !editable/);
assert.match(html, /els.importPanel.hidden = !editable/);
assert.match(html, /Open any saved puzzle to view the board/);
assert.match(html, /id="librarySearch"/);
assert.match(html, /id="volumeFilters"/);
assert.match(html, /id="prevPuzzleBtn"/);
assert.match(html, /id="nextPuzzleBtn"/);
assert.match(html, /function volumeOf/);
assert.match(html, /function stepPuzzle/);
assert.match(html, /ArrowLeft/);
assert.match(html, /ArrowRight/);
const keydown = html.slice(html.indexOf("document.addEventListener('keydown'"));
const signedKeys = keydown.indexOf("if (canEditLayout())");
const playKeys = keydown.indexOf("selectByKey");
assert.ok(signedKeys > 0 && playKeys > signedKeys, "signed-in letter keys run before character play");
assert.doesNotMatch(keydown, /mode === 'map' && canEditLayout\(\)/);
assert.match(keydown, /MAP_ITEM_BY_SHORTCUT\[letter\]\) selectMapItem/);
assert.match(keydown, /letter === 'e'\) setMode\('erase'\)/);
assert.match(keydown, /letter === 'x'\) setMode\('x'\)/);
assert.match(html, /shortcut: 'T'/);
assert.match(html, /shortcut: 'C'/);
assert.match(html, /shortcut: 'V'/);
assert.match(html, /class="play-key-hint"/);
assert.match(html, /body\.view-only \.layout-list \{\s*display: grid/);
assert.match(html, /Sign in with Google to open a board/);
assert.doesNotMatch(html, /keep editing walls, rooms, and objects/);
assert.doesNotMatch(html, /Expected \$\{n\} labels/);

const db = new LocalD1();
const env = envWith(db);
const deps = { now: clock(), id: ids() };

{
  const noKey = await call(env, "GET", "/api/layouts", { key: null });
  assert.equal(noKey.status, 200);
  assert.deepEqual(noKey.body.layouts, []);
  const badKey = await call(env, "GET", "/api/layouts", { key: "nope-nope-nope" });
  assert.equal(badKey.status, 200);
  assert.deepEqual(badKey.body.layouts, []);
  const noWrite = await call(env, "POST", "/api/layouts", { key: null, body: sample(), deps });
  assert.equal(noWrite.status, 401);
  assert.equal(noWrite.body.error, "Sign in required");
  const badWrite = await call(env, "PUT", "/api/layouts/00000000-0000-4000-8000-000000000099", { key: "nope-nope-nope", body: sample() });
  assert.equal(badWrite.status, 401);
}

{
  const empty = await call(env, "GET", "/api/layouts", { deps });
  assert.equal(empty.status, 200);
  assert.deepEqual(empty.body.layouts, []);
}

{
  const created = await call(env, "POST", "/api/layouts", { body: sample(), deps });
  assert.equal(created.status, 201);
  assert.equal(created.body.layout.id, "00000000-0000-4000-8000-000000000001");
  assert.equal(created.body.layout.created_at, "2026-10-08T12:00:00.000Z");
  assert.deepEqual(created.body.layout.walls, ["h,0,0", "v,1,2"]);
  assert.deepEqual(created.body.layout.objects, [{ r: 0, c: 1, id: "table" }]);
  assert.equal(created.body.layout.marks[0].pencil[0], 0);

  const roomOnly = await call(env, "POST", "/api/layouts", {
    body: sample({ title: "Rooms only", objects: undefined, marks: undefined }),
    deps,
  });
  assert.equal(roomOnly.status, 201);
  assert.deepEqual(roomOnly.body.layout.objects, []);
  assert.deepEqual(roomOnly.body.layout.marks, []);

  const listed = await call(env, "GET", "/api/layouts", { deps });
  assert.equal(listed.body.layouts.length, 2);
  assert.equal(listed.body.layouts[0].title, "Rooms only");
  assert.equal(listed.body.layouts[0].walls, undefined);
  assert.equal(listed.body.layouts[1].width, 4);
  assert.equal(listed.body.layouts[1].height, 3);

  const fetched = await call(env, "GET", "/api/layouts/00000000-0000-4000-8000-000000000001", { deps });
  assert.equal(fetched.status, 200);
  assert.equal(fetched.body.layout.title, "Manor study");

  const updated = await call(env, "PUT", "/api/layouts/00000000-0000-4000-8000-000000000001", {
    body: sample({
      title: "Manor study",
      objects: [{ r: 0, c: 1, id: "table" }, { r: 1, c: 1, id: "tree" }],
    }),
    deps,
  });
  assert.equal(updated.status, 200);
  assert.deepEqual(updated.body.layout.walls, ["h,0,0", "v,1,2"]);
  assert.deepEqual(updated.body.layout.objects, [
    { r: 0, c: 1, id: "table" },
    { r: 1, c: 1, id: "tree" },
  ]);
  assert.equal(updated.body.layout.created_at, "2026-10-08T12:00:00.000Z");
  assert.notEqual(updated.body.layout.updated_at, updated.body.layout.created_at);

  const after = await call(env, "GET", "/api/layouts", { deps });
  assert.equal(after.body.layouts[0].id, "00000000-0000-4000-8000-000000000001");

  const removed = await call(env, "DELETE", "/api/layouts/00000000-0000-4000-8000-000000000002", { deps });
  assert.equal(removed.status, 200);
  const gone = await call(env, "GET", "/api/layouts/00000000-0000-4000-8000-000000000002", { deps });
  assert.equal(gone.status, 404);
}

{
  const cases = [
    sample({ title: "  " }),
    sample({ width: 1, height: 3 }),
    sample({ width: 31, height: 24, walls: [], objects: [], marks: [] }),
    sample({ width: 24, height: 31, walls: [], objects: [], marks: [] }),
    sample({ walls: ["h,9,0"] }),
    sample({ walls: ["wall"] }),
    sample({ objects: [{ r: 0, c: 1, id: "Tree" }] }),
    sample({ marks: [{ r: 0, c: 0, confirmed: 9, blocked: false, pencil: [] }] }),
    sample({ marks: [{ r: 0, c: 0, confirmed: 0, blocked: true, pencil: [] }] }),
    sample({ characters: [] }),
  ];
  for (const body of cases) {
    const response = await call(env, "POST", "/api/layouts", { body, deps });
    assert.equal(response.status, 400, JSON.stringify(body));
  }

  const lastWins = await call(env, "POST", "/api/layouts", {
    body: sample({
      objects: [{ r: 0, c: 0, id: "plant" }, { r: 0, c: 0, id: "statue" }],
    }),
    deps,
  });
  assert.equal(lastWins.status, 201);
  assert.deepEqual(lastWins.body.layout.objects, [{ r: 0, c: 0, id: "statue" }]);

  const stacked = await call(env, "POST", "/api/layouts", {
    body: sample({
      title: "Stacked deck",
      objects: [
        { r: 0, c: 1, id: "barrel" },
        { r: 0, c: 0, id: "ship" },
        { r: 0, c: 1, id: "ship" },
        { r: 0, c: 2, id: "ship" },
        { r: 1, c: 0, id: "bed" },
        { r: 1, c: 0, id: "crate" },
      ],
    }),
    deps,
  });
  assert.equal(stacked.status, 201, JSON.stringify(stacked.body));
  assert.deepEqual(stacked.body.layout.objects, [
    { r: 0, c: 0, id: "ship" },
    { r: 0, c: 1, id: "ship" },
    { r: 0, c: 1, id: "barrel" },
    { r: 0, c: 2, id: "ship" },
    { r: 1, c: 0, id: "bed" },
    { r: 1, c: 0, id: "crate" },
  ]);
  const stackedRow = await db.prepare("SELECT objects_json FROM layouts WHERE id = ?").bind(stacked.body.layout.id).first();
  assert.equal(stackedRow.objects_json, JSON.stringify(stacked.body.layout.objects));
  const stackedGet = await call(env, "GET", `/api/layouts/${stacked.body.layout.id}`, { key: null });
  assert.deepEqual(stackedGet.body.layout.objects, stacked.body.layout.objects);

  const furniture = await call(env, "POST", "/api/layouts", {
    body: sample({
      title: "Cabin",
      objects: [
        { r: 0, c: 0, id: "chair" },
        { r: 0, c: 0, id: "ship" },
        { r: 0, c: 1, id: "ship" },
        { r: 0, c: 1, id: "bed" },
        { r: 0, c: 2, id: "bed" },
        { r: 1, c: 0, id: "ship" },
        { r: 1, c: 0, id: "barrel" },
      ],
    }),
    deps,
  });
  assert.equal(furniture.status, 201, JSON.stringify(furniture.body));
  assert.deepEqual(furniture.body.layout.objects, [
    { r: 0, c: 0, id: "ship" },
    { r: 0, c: 0, id: "chair" },
    { r: 0, c: 1, id: "ship" },
    { r: 0, c: 1, id: "bed" },
    { r: 0, c: 2, id: "bed" },
    { r: 1, c: 0, id: "ship" },
    { r: 1, c: 0, id: "barrel" },
  ]);
  const furnitureRow = await db.prepare("SELECT objects_json, user_sub FROM layouts WHERE id = ?").bind(furniture.body.layout.id).first();
  assert.equal(furnitureRow.objects_json, JSON.stringify(furniture.body.layout.objects));
  assert.equal(furnitureRow.user_sub, "kim-sub");
  const furniturePut = await call(env, "PUT", `/api/layouts/${furniture.body.layout.id}`, {
    body: sample({
      title: "Cabin",
      objects: furniture.body.layout.objects,
    }),
    deps,
  });
  assert.equal(furniturePut.status, 200, JSON.stringify(furniturePut.body));
  assert.deepEqual(furniturePut.body.layout.objects, furniture.body.layout.objects);
  assert.equal(furniturePut.body.layout.user_sub, undefined);

  const tooMany = [];
  for (let n = 0; n < 4 * 3 * 2 + 1; n++) tooMany.push({ r: 0, c: 0, id: n % 2 ? "barrel" : "ship" });
  const overflow = await call(env, "POST", "/api/layouts", {
    body: sample({ title: "Too many", objects: tooMany }),
    deps,
  });
  assert.equal(overflow.status, 400);

  const debris = await call(env, "POST", "/api/layouts", {
    body: sample({
      title: "Debris",
      objects: [
        { r: 1, c: 2, id: "rubble" },
        { r: 0, c: 0, id: "boulder" },
      ],
    }),
    deps,
  });
  assert.equal(debris.status, 201);
  assert.deepEqual(debris.body.layout.objects, [
    { r: 0, c: 0, id: "boulder" },
    { r: 1, c: 2, id: "rubble" },
  ]);
  const stored = await db.prepare("SELECT objects_json FROM layouts WHERE id = ?").bind(debris.body.layout.id).first();
  assert.equal(stored.objects_json, JSON.stringify([
    { r: 0, c: 0, id: "boulder" },
    { r: 1, c: 2, id: "rubble" },
  ]));

  const yard = await call(env, "POST", "/api/layouts", {
    body: sample({
      title: "Yard",
      objects: [
        { r: 1, c: 1, id: "bush" },
        { r: 0, c: 0, id: "horse" },
        { r: 0, c: 2, id: "crate" },
      ],
    }),
    deps,
  });
  assert.equal(yard.status, 201);
  assert.deepEqual(yard.body.layout.objects, [
    { r: 0, c: 0, id: "horse" },
    { r: 0, c: 2, id: "crate" },
    { r: 1, c: 1, id: "bush" },
  ]);
  const yardRow = await db.prepare("SELECT objects_json FROM layouts WHERE id = ?").bind(yard.body.layout.id).first();
  assert.equal(yardRow.objects_json, JSON.stringify(yard.body.layout.objects));
  const yardGet = await call(env, "GET", `/api/layouts/${yard.body.layout.id}`, { key: null });
  assert.equal(yardGet.status, 200);
  assert.deepEqual(yardGet.body.layout.objects, yard.body.layout.objects);
}

{
  const missing = await call(env, "PUT", "/api/layouts/00000000-0000-4000-8000-000000000099", { body: sample(), deps });
  assert.equal(missing.status, 404);
  const badMethod = await call(env, "PATCH", "/api/layouts", { deps });
  assert.equal(badMethod.status, 405);
  const badPath = await call(env, "GET", "/api/layouts/not-an-id", { deps });
  assert.equal(badPath.status, 404);
  const invalid = await call(env, "POST", "/api/layouts", { body: "{", deps });
  assert.equal(invalid.status, 400);
}

{
  const other = new Request("https://murdoku-grid.test/", { method: "GET" });
  const response = await worker.fetch(other, env);
  assert.equal(response.status, 404);
  const api = await worker.fetch(new Request("https://murdoku-grid.test/api/layouts"), env);
  assert.equal(api.status, 200);
  const listed = await api.json();
  assert.ok(Array.isArray(listed.layouts));
  assert.equal(listed.layouts.some((layout) => layout.user_sub != null), false);
}

{
  const owned = await call(env, "POST", "/api/layouts", {
    body: { ...sample(), title: "Kim only", user_sub: "other-sub" },
    deps,
  });
  assert.equal(owned.status, 201);
  assert.equal(owned.body.layout.mine, true);
  assert.equal(owned.body.layout.user_sub, undefined);
  const kimList = await call(env, "GET", "/api/layouts", { deps });
  const kimItem = kimList.body.layouts.find((layout) => layout.id === owned.body.layout.id);
  assert.equal(kimItem.mine, true);
  assert.equal(kimItem.user_sub, undefined);
  const anonList = await call(env, "GET", "/api/layouts", { key: null });
  const anonItem = anonList.body.layouts.find((layout) => layout.id === owned.body.layout.id);
  assert.ok(anonItem);
  assert.equal(anonItem.mine, undefined);
  assert.equal(anonItem.title, "Kim only");
  const otherList = await call(env, "GET", "/api/layouts", { key: OTHER, deps });
  const otherItem = otherList.body.layouts.find((layout) => layout.id === owned.body.layout.id);
  assert.ok(otherItem);
  assert.equal(otherItem.mine, undefined);
  const otherRead = await call(env, "GET", `/api/layouts/${owned.body.layout.id}`, { key: null });
  assert.equal(otherRead.status, 200);
  assert.equal(otherRead.body.layout.title, "Kim only");
  assert.equal(otherRead.body.layout.mine, undefined);
  const otherWrite = await call(env, "PUT", `/api/layouts/${owned.body.layout.id}`, {
    key: OTHER,
    body: sample({ title: "Taken" }),
    deps,
  });
  assert.equal(otherWrite.status, 404);
  const otherDelete = await call(env, "DELETE", `/api/layouts/${owned.body.layout.id}`, { key: OTHER, deps });
  assert.equal(otherDelete.status, 404);
  const stillThere = await call(env, "GET", `/api/layouts/${owned.body.layout.id}`, { deps });
  assert.equal(stillThere.status, 200);
  assert.equal(stillThere.body.layout.title, "Kim only");
  const row = db.db.prepare("SELECT user_sub FROM layouts WHERE id = ?").get(owned.body.layout.id);
  assert.equal(row.user_sub, "kim-sub");
}

{
  const created = await call(env, "POST", "/api/layouts", {
    body: sample({ title: "Vol1 #67" }),
    deps,
  });
  assert.equal(created.status, 201, created.body?.error);
  const id = created.body.layout.id;
  const mochoUpdate = await call(env, "PUT", `/api/layouts/${id}`, {
    key: MOCHO,
    body: sample({ title: "Vol1 #67", objects: [{ r: 0, c: 1, id: "tree" }] }),
    deps,
  });
  assert.equal(mochoUpdate.status, 200, JSON.stringify(mochoUpdate.body));
  assert.equal(mochoUpdate.body.layout.title, "Vol1 #67");
  assert.deepEqual(mochoUpdate.body.layout.objects, [{ r: 0, c: 1, id: "tree" }]);
  assert.equal(mochoUpdate.body.layout.mine, undefined);
  assert.equal(mochoUpdate.body.layout.user_sub, undefined);
  const owner = db.db.prepare("SELECT user_sub, title FROM layouts WHERE id = ?").get(id);
  assert.equal(owner.user_sub, "kim-sub");
  assert.equal(owner.title, "Vol1 #67");

  const kimList = await call(env, "GET", "/api/layouts", { deps });
  const kimItem = kimList.body.layouts.find((layout) => layout.id === id);
  assert.equal(kimItem.mine, true);
  assert.equal(kimItem.title, "Vol1 #67");
  const mochoList = await call(env, "GET", "/api/layouts", { key: MOCHO, deps });
  const mochoItem = mochoList.body.layouts.find((layout) => layout.id === id);
  assert.equal(mochoItem.mine, undefined);

  const mochoDelete = await call(env, "DELETE", `/api/layouts/${id}`, { key: MOCHO, deps });
  assert.equal(mochoDelete.status, 404);
  assert.equal(db.db.prepare("SELECT title FROM layouts WHERE id = ?").get(id).title, "Vol1 #67");

  const cased = await call(env, "PUT", `/api/layouts/${id}`, {
    key: KIM_CASE,
    body: sample({ title: "Vol1 #67 revised" }),
    deps,
  });
  assert.equal(cased.status, 200, JSON.stringify(cased.body));
  assert.equal(cased.body.layout.mine, undefined);
  assert.equal(db.db.prepare("SELECT user_sub, title FROM layouts WHERE id = ?").get(id).user_sub, "kim-sub");
  assert.equal(db.db.prepare("SELECT title FROM layouts WHERE id = ?").get(id).title, "Vol1 #67 revised");

  const near = await call(env, "PUT", `/api/layouts/${id}`, {
    key: NEAR,
    body: sample({ title: "Taken by alias" }),
    deps,
  });
  assert.equal(near.status, 404);
  assert.equal(db.db.prepare("SELECT title FROM layouts WHERE id = ?").get(id).title, "Vol1 #67 revised");

  const spoof = await call(env, "PUT", `/api/layouts/${id}`, {
    key: OTHER,
    body: sample({ title: "Spoofed", email: "kim.lau817@gmail.com" }),
    deps,
  });
  assert.equal(spoof.status, 404);
  assert.equal(db.db.prepare("SELECT title FROM layouts WHERE id = ?").get(id).title, "Vol1 #67 revised");

  const unsigned = await call(env, "PUT", `/api/layouts/${id}`, {
    key: null,
    body: sample({ title: "Unsigned" }),
    deps,
  });
  assert.equal(unsigned.status, 401);
  assert.equal(unsigned.body.error, "Sign in required");

  const own = await call(env, "POST", "/api/layouts", {
    key: MOCHO,
    body: sample({ title: "Mocho original" }),
    deps,
  });
  assert.equal(own.status, 201);
  assert.equal(own.body.layout.mine, true);
  const ownRow = db.db.prepare("SELECT user_sub FROM layouts WHERE id = ?").get(own.body.layout.id);
  assert.equal(ownRow.user_sub, "mocho-sub");
  const kimOnMocho = await call(env, "PUT", `/api/layouts/${own.body.layout.id}`, {
    body: sample({ title: "Edited by Kim" }),
    deps,
  });
  assert.equal(kimOnMocho.status, 200, JSON.stringify(kimOnMocho.body));
  assert.equal(kimOnMocho.body.layout.mine, undefined);
  assert.equal(kimOnMocho.body.layout.title, "Edited by Kim");
  assert.equal(db.db.prepare("SELECT user_sub FROM layouts WHERE id = ?").get(own.body.layout.id).user_sub, "mocho-sub");
  const kimDelete = await call(env, "DELETE", `/api/layouts/${own.body.layout.id}`, { deps });
  assert.equal(kimDelete.status, 404);
  const mochoDeleteOwn = await call(env, "DELETE", `/api/layouts/${own.body.layout.id}`, { key: MOCHO, deps });
  assert.equal(mochoDeleteOwn.status, 200);
  const ownerDelete = await call(env, "DELETE", `/api/layouts/${id}`, { deps });
  assert.equal(ownerDelete.status, 200);
}

{
  const before = db.db.prepare("SELECT COUNT(*) AS n FROM layouts").get().n;
  for (let i = 0; i < 8; i++) {
    const created = await call(env, "POST", "/api/layouts", {
      body: sample({ title: `Batch ${i}` }),
      deps,
    });
    assert.equal(created.status, 201);
  }
  const listed = await call(env, "GET", "/api/layouts", { deps });
  const stored = db.db.prepare("SELECT COUNT(*) AS n FROM layouts").get().n;
  assert.equal(stored, before + 8);
  assert.equal(listed.body.layouts.length, stored);
  assert.equal(listed.body.layouts.filter((layout) => layout.title.startsWith("Batch ")).length, 8);
}

{
  for (const title of ["Vol1 #11", "Vol1 #2", "Notes", "Vol1 #5"]) {
    const created = await call(env, "POST", "/api/layouts", { body: sample({ title }), deps });
    assert.equal(created.status, 201, created.body?.error);
  }
  const listed = await call(env, "GET", "/api/layouts", { deps });
  const titles = listed.body.layouts
    .map((layout) => layout.title)
    .filter((title) => title.startsWith("Vol1 #") || title === "Notes");
  assert.deepEqual(titles, ["Vol1 #2", "Vol1 #5", "Vol1 #11", "Notes"]);

  const windowed = await call(env, "POST", "/api/layouts", {
    body: sample({
      title: "Window study",
      walls: ["h,0,0", "h,0,1", "v,1,2"],
      windows: ["h,0,1"],
      objects: [{ r: 0, c: 0, id: "cash-register" }],
    }),
    deps,
  });
  assert.equal(windowed.status, 201, windowed.body?.error);
  assert.deepEqual(windowed.body.layout.walls, ["h,0,0", "v,1,2"]);
  assert.deepEqual(windowed.body.layout.windows, ["h,0,1"]);
  assert.deepEqual(windowed.body.layout.objects, [{ r: 0, c: 0, id: "cash-register" }]);
  const again = await call(env, "GET", `/api/layouts/${windowed.body.layout.id}`, { deps });
  assert.deepEqual(again.body.layout.windows, ["h,0,1"]);

  const badWindow = await call(env, "POST", "/api/layouts", {
    body: sample({ title: "Bad window", windows: ["pane"] }),
    deps,
  });
  assert.equal(badWindow.status, 400);
}

{
  const characters = [];
  for (let i = 0; i < 23; i++) characters.push(String.fromCharCode(65 + i));
  characters.push("V");
  const created = await call(env, "POST", "/api/layouts", {
    body: {
      title: "Vol3 #80",
      width: 24,
      height: 24,
      characters,
      walls: ["h,11,0", "v,0,11"],
      windows: ["h,11,1"],
      objects: [
        { r: 0, c: 0, id: "table" },
        { r: 23, c: 23, id: "tree" },
      ],
      marks: [{ r: 23, c: 0, confirmed: null, blocked: false, pencil: [0, 23] }],
    },
    deps,
  });
  assert.equal(created.status, 201, created.body?.error);
  assert.equal(created.body.layout.width, 24);
  assert.equal(created.body.layout.height, 24);
  const loaded = await call(env, "GET", `/api/layouts/${created.body.layout.id}`);
  assert.equal(loaded.status, 200);
  assert.equal(loaded.body.layout.width, 24);
  assert.equal(loaded.body.layout.height, 24);
  assert.deepEqual(loaded.body.layout.walls, ["h,11,0", "v,0,11"]);
  assert.deepEqual(loaded.body.layout.windows, ["h,11,1"]);
  assert.deepEqual(loaded.body.layout.objects, [
    { r: 0, c: 0, id: "table" },
    { r: 23, c: 23, id: "tree" },
  ]);

  const tooBig = await call(env, "POST", "/api/layouts", {
    body: sample({ title: "Too big", width: 31, height: 31, walls: [], objects: [], marks: [] }),
    deps,
  });
  assert.equal(tooBig.status, 400);
  assert.match(tooBig.body.error, /integers from 2 to 30/);
}

console.log("layouts api tests passed");
