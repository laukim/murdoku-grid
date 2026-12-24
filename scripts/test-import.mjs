import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { importPlaygroundLayout, KNOWN_OBJECT_IDS, layoutInsertSql } from "../layout-import.js";
import { normalizeLayoutInput } from "../worker/layouts.js";
import { shipHullMarkup } from "../js/ship-hull.js";
import {
  FURNITURE_IDS,
  STACK_BASE_IDS,
  applyGuestShipCell,
  applyMapItem,
  cellShowsItem,
  eraseTopLayer,
  isGuestShip,
  mergeObjectList,
  objectBlocksCell,
  paintPlan,
} from "../js/object-stack.js";

const root = fileURLToPath(new URL("..", import.meta.url));

function expectImport(input, options) {
  const layout = importPlaygroundLayout(input, options);
  const normalized = normalizeLayoutInput(layout);
  assert.equal(normalized.ok, true, normalized.error || JSON.stringify(layout));
  assert.deepEqual(normalized.value, layout);
  return layout;
}

function expectReject(input, pattern) {
  assert.throws(() => importPlaygroundLayout(input), pattern);
}

const page = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const catalog = page.slice(page.indexOf("const FURNITURE_ITEMS"), page.indexOf("const MAP_ITEMS"));
const pickerIds = [...catalog.matchAll(/id: '([^']+)'/g)].map((match) => match[1]);
assert.deepEqual(pickerIds, KNOWN_OBJECT_IDS);
const furnitureBlock = page.slice(page.indexOf("const FURNITURE_ITEMS"), page.indexOf("const OBSTACLE_ITEMS"));
const obstacleBlock = page.slice(page.indexOf("const OBSTACLE_ITEMS"), page.indexOf("const MAP_ITEMS"));

function catalogEntry(block, id) {
  const start = block.indexOf(`id: '${id}'`);
  assert.ok(start >= 0, `${id} is in the catalog`);
  const next = block.indexOf("\n      {", start + 1);
  return block.slice(start, next === -1 ? block.length : next);
}

for (const id of ["boulder", "rubble", "crate", "bush", "cow", "boar", "barrel"]) {
  const entry = catalogEntry(obstacleBlock, id);
  assert.equal(entry.includes("stretchable"), false, `${id} stays a single cell`);
  assert.equal(entry.includes("blocksPlacement: false"), false, `${id} blocks placement`);
  assert.match(entry, /category: 'obstacle'/);
}

const horse = catalogEntry(furnitureBlock, "horse");
assert.equal(horse.includes("stretchable"), false, "horse stays a single cell");
assert.match(horse, /blocksPlacement: false/);
assert.match(horse, /category: 'furniture'/);
assert.match(horse, /shortcut: 'Y'/);
assert.match(catalogEntry(obstacleBlock, "crate"), /shortcut: 'N'/);
assert.match(catalogEntry(obstacleBlock, "bush"), /shortcut: 'F'/);
assert.match(catalogEntry(obstacleBlock, "cow"), /shortcut: 'K'/);
assert.match(catalogEntry(obstacleBlock, "boar"), /shortcut: 'J'/);
assert.match(catalogEntry(obstacleBlock, "barrel"), /shortcut: 'Q'/);

const SHIP_SVG = '<svg viewBox="0 0 24 24"><rect x="2.5" y="5.5" width="19" height="13" rx="6.5"/><path d="M12 6.8v10.4"/><path d="M4.8 9.5h4"/><path d="M4.8 12h4"/><path d="M4.8 14.5h4"/><path d="M15.2 9.5h4"/><path d="M15.2 12h4"/><path d="M15.2 14.5h4"/></svg>';
const BARREL_SVG = '<svg viewBox="0 0 24 24"><path d="M7.5 6.2C7.5 4.8 9.5 3.8 12 3.8s4.5 1 4.5 2.4v11.2c0 1.4-2 2.4-4.5 2.4s-4.5-1-4.5-2.4V6.2z"/><path d="M7.5 6.2C7.5 7.4 9.5 8.2 12 8.2s4.5-.8 4.5-2"/><path d="M7.5 10.2h9"/><path d="M7.5 15h9"/><path d="M9.5 6.6v10.6"/><path d="M12 4.6v13.4"/><path d="M14.5 6.6v10.6"/></svg>';
const ship = catalogEntry(furnitureBlock, "ship");
assert.match(ship, /stretchable: true/);
assert.match(ship, /blocksPlacement: false/);
assert.match(ship, /category: 'furniture'/);
assert.match(ship, /shortcut: 'L'/);
assert.ok(ship.includes(SHIP_SVG), "ship uses the approved longboat SVG");
assert.equal(page.split(SHIP_SVG).length, 2, "approved ship SVG is pasted once");
const barrel = catalogEntry(obstacleBlock, "barrel");
assert.ok(barrel.includes(BARREL_SVG), "barrel uses the approved drum SVG");
assert.equal(page.split(BARREL_SVG).length, 2, "approved barrel SVG is pasted once");
assert.equal(barrel.includes("fill="), false, "barrel stays stroke-only");
assert.equal(ship.includes("fill="), false, "ship stays stroke-only");

const car = catalogEntry(furnitureBlock, "car");
assert.match(car, /stretchable: true/);
assert.match(car, /blocksPlacement: false/);
assert.match(car, /shortcut: 'A'/);
assert.match(page, /const horizontalOnly = id === 'car'/);
assert.match(page, /if \(itemId === 'car'\) return carSvg\(neighbors\)/);
assert.match(page, /if \(itemId === 'ship'\) return shipSvg\(neighbors, r, c\)/);
const stretchFn = page.slice(page.indexOf("function stretchSvgForCell"), page.indexOf("function appendMapItemIcon"));
assert.doesNotMatch(stretchFn, /horse|crate|bush|cow|boar|barrel/);
const shipFn = page.slice(page.indexOf("function shipSvg"), page.indexOf("function shipRunSvg"));
assert.match(shipFn, /return getMapItem\('ship'\)\.svg/);
assert.match(shipFn, /!n\.left && !n\.right && !n\.up && !n\.down/);
assert.match(shipFn, /shipHullMarkup\(shipComponentCells\(r, c\), r, c\)/);
assert.match(page, /function shipComponentCells/);
assert.match(page.slice(page.indexOf("function shipComponentCells"), page.indexOf("function shipSvg")), /featureNeighbors/);
assert.match(page, /A6\.5 6\.5/);
assert.doesNotMatch(page, /function shipCornerSvg/);
assert.match(page, /id="redoBtn"/);
assert.match(page, /function redo\(\)/);
assert.match(page, /redoStack = \[\]/);
const redoKeys = page.slice(page.indexOf("document.addEventListener('keydown'"));
assert.match(redoKeys, /key === 'z' && e\.shiftKey/);
assert.match(redoKeys, /key === 'y'/);
assert.match(redoKeys, /redo\(\)/);
assert.ok(redoKeys.indexOf("redo()") < redoKeys.indexOf("MAP_ITEM_BY_SHORTCUT"), "redo is handled before Horse's Y");

{
  const wide = [[0, 0], [0, 1], [0, 2], [1, 0], [1, 1], [1, 2]];
  const rail = shipHullMarkup(wide, 0, 1);
  assert.match(rail, /5\.5L/, "3×2 top rail stays straight across the middle");
  assert.doesNotMatch(rail, /M5\.5 5\.5/, "3×2 middle is not a square corner");
  const bow = shipHullMarkup(wide, 0, 0);
  assert.match(bow, /2\.5 2[46]/, "3×2 left bow reaches the rounded tip");
  assert.match(bow, /5\.5/, "3×2 hull keeps the top rail");
  assert.doesNotMatch(bow, /M5\.5 5\.5/, "3×2 bow is not a square corner");
  assert.match(bow, /L2\.86 /, "3×2 bow is a curve, not a rectangle");
  assert.match(bow, /overflow="visible"/, "the bow stroke can cross the shared edge");
  const stern = shipHullMarkup(wide, 0, 2);
  assert.match(stern, /21\.5 2[46]/, "3×2 right bow mirrors the left");
  const tall = [[0, 0], [0, 1], [1, 0], [1, 1], [2, 0], [2, 1]];
  const top = shipHullMarkup(tall, 0, 0);
  assert.match(top, /2\.5/, "2×3 bow is on the short top end");
  assert.match(top, /5\.5/, "2×3 side stays straight under the bow");
  const ell = shipHullMarkup([[0, 0], [0, 1], [0, 2], [1, 0], [2, 0]], 0, 0);
  assert.match(ell, /L5\.6 15\.93/, "an L rounds the convex corner");
  assert.doesNotMatch(ell, /fill=/);

  const block = (rows, cols) => {
    const cells = [];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) cells.push([r, c]);
    }
    return cells;
  };
  const fourByThree = block(3, 4);
  const end = shipHullMarkup(fourByThree, 0, 0);
  assert.match(end, /M21 5\.5L26 5\.5/, "4×3 top rail enters the first column");
  assert.match(end, /L2\.66 21\.59/, "4×3 corner is rounded, not a full-height semicircle");
  assert.match(end, /22\.5 6\.8L22\.5 26/, "4×3 leading cell keeps one thwart");
  assert.doesNotMatch(end, /M5\.5 5\.5/, "4×3 corner is not square");
  assert.doesNotMatch(end, /M4\.31 /, "4×3 end is not the three-row semicircle");
  const bay = shipHullMarkup(fourByThree, 1, 0);
  assert.match(bay, /2\.5 24L2\.5 0/, "4×3 end column keeps a straight side across the cell");
  assert.match(bay, /9\.05 12L20\.43 12/, "4×3 end bay keeps the slats");
  assert.match(shipHullMarkup(fourByThree, 0, 2), /M-2 5\.5L26 5\.5/, "4×3 rail runs across an interior cell");
  const farEnd = shipHullMarkup(fourByThree, 0, 3);
  assert.match(farEnd, /M-2 5\.5L3 5\.5/, "4×3 top rail enters the last column");

  const threeByFour = block(4, 3);
  const topEnd = shipHullMarkup(threeByFour, 0, 0);
  assert.match(topEnd, /M5\.5 21L5\.5 26/, "3×4 side rail enters the top row");
  assert.match(topEnd, /L21\.59 2\.66/, "3×4 corner is rounded, not a full-width semicircle");
  assert.match(topEnd, /6\.8 22\.5L26 22\.5/, "3×4 leading cell keeps one thwart");
  assert.doesNotMatch(topEnd, /M4\.31 /, "3×4 end is not the four-row semicircle");
  const topBay = shipHullMarkup(threeByFour, 0, 1);
  assert.match(topBay, /24 2\.5L0 2\.5/, "3×4 top end runs across the middle column");
  assert.match(topBay, /12 9\.05L12 20\.43/, "3×4 end bay keeps the slats");
  assert.match(shipHullMarkup(threeByFour, 2, 0), /M5\.5 -2L5\.5 26/, "3×4 side runs across an interior row");
}
const stretchCss = page.slice(page.indexOf(".cell .map-feature-stretch svg"), page.indexOf(".cell .map-feature-stretch.is-underlay"));
assert.match(stretchCss, /width: 88%;\s*height: 88%;/, "bed, carpet, car, and oil-slick stretch drawings stay at 88%");
assert.match(stretchCss, /\.map-feature-stretch\.ship-span svg \{[^}]*width: var\(--cell-size\);\s*height: var\(--cell-size\);/s, "a multi-cell ship fills the cell border box");
const iconFn = page.slice(page.indexOf("function appendMapItemIcon"), page.indexOf("function selectMapItem"));
assert.match(iconFn, /itemId === 'ship' && \(neighbors\.left \|\| neighbors\.right \|\| neighbors\.up \|\| neighbors\.down\)/);
assert.match(iconFn, /ship-span/);
const neighborFn = page.slice(page.indexOf("function featureNeighbors"), page.indexOf("function tableSvg"));
assert.match(neighborFn, /const horizontalOnly = id === 'car'/);
assert.match(neighborFn, /edgeClosed/);
assert.match(neighborFn, /cellShowsItem/);
assert.doesNotMatch(neighborFn, /ship|barrel/);
assert.deepEqual(
  [...furnitureBlock.matchAll(/id: '([^']+)'/g)].map((match) => match[1]),
  FURNITURE_IDS,
);
assert.deepEqual(STACK_BASE_IDS, ["bed", "carpet", "oil-slick", "ship"]);
const buildCell = page.slice(page.indexOf("function buildCellElement"), page.indexOf("function refreshCell"));
const stackedDraw = buildCell.indexOf("appendMapItemIcon(div, cell.feature, false, r, c);\n        appendMapItemIcon(div, cell.cover, false, r, c, true);");
assert.ok(stackedDraw > buildCell.indexOf("plan.kind === 'stack'"), "merged base is drawn before the obstacle");
assert.match(page, /eraseTopLayer\(cell\)/);
assert.match(page, /objectBlocksCell\(cell\)/);
assert.match(page, /applyGuestShipCell/);
assert.match(page, /restoreGuestShipCell/);
assert.match(page, /delete drawn\.id/);

const shortcuts = [...catalog.matchAll(/shortcut: '([^']+)'/g)].map((match) => match[1]);
assert.equal(new Set(shortcuts).size, shortcuts.length, "map letters are unique");
for (const reserved of ["E", "X"]) {
  assert.equal(shortcuts.includes(reserved), false, `${reserved} stays a mode key`);
}

const garden = JSON.parse(readFileSync(new URL("../examples/garden-path.json", import.meta.url), "utf8"));
{
  const layout = expectImport(garden);
  assert.equal(layout.title, "Garden path");
  assert.equal(layout.width, 4);
  assert.equal(layout.height, 3);
  assert.deepEqual(layout.characters, ["A", "B", "C", "V"]);
  assert.deepEqual(layout.walls, ["h,1,0", "h,1,1", "h,1,2", "v,0,1", "v,1,1", "v,2,2"]);
  assert.deepEqual(layout.objects, [{ r: 0, c: 2, id: "tree" }]);
  assert.deepEqual(layout.marks, []);
}

{
  const layout = expectImport({
    name: "Study",
    zones: [
      [1, 1, "2", "2"],
      [1, 1, 2, 2],
      [3, 3, 3, 2],
    ],
    walls: [
      { dir: "horizontal", r: 0, c: 0 },
      ["v", 0, 0],
      { from: [2, 2], to: [2, 3] },
    ],
    obstacles: [
      ["", "Tree", "", ""],
      ["-", "-", "-", "-"],
      [".", ".", ".", "."],
    ],
    objects: [{ row: 2, col: 0, type: "oil slick" }],
  });
  assert.equal(layout.title, "Study");
  assert.deepEqual(layout.walls, ["h,0,0", "h,1,0", "h,1,1", "h,1,2", "v,0,0", "v,0,1", "v,1,1", "v,2,2"]);
  assert.deepEqual(layout.objects, [
    { r: 0, c: 1, id: "tree" },
    { r: 2, c: 0, id: "oil-slick" },
  ]);
  assert.deepEqual(layout.characters, ["A", "B", "V"]);
}

{
  const layout = expectImport({
    title: "Segments",
    width: 4,
    height: 3,
    walls: ["v,0,1", { edge: "h", row: 1, col: 2 }, [[0, 2], [0, 3]]],
    features: [{ x: 1, y: 2, kind: "bookshelf" }],
    marks: [{ r: 0, c: 0, confirmed: "A", blocked: false, pencil: ["B", "V"] }],
  });
  assert.equal(layout.title, "Segments");
  assert.deepEqual(layout.walls, ["h,1,2", "v,0,1", "v,0,2"]);
  assert.deepEqual(layout.objects, [{ r: 2, c: 1, id: "bookshelf" }]);
  assert.deepEqual(layout.marks, [{ r: 0, c: 0, confirmed: 0, blocked: false, pencil: [] }]);
}

{
  const layout = expectImport({
    title: "Debris",
    width: 4,
    height: 3,
    obstacles: [
      { r: 0, c: 1, id: "boulder" },
      { r: 2, c: 3, type: "Rubble" },
    ],
  });
  assert.deepEqual(layout.objects, [
    { r: 0, c: 1, id: "boulder" },
    { r: 2, c: 3, id: "rubble" },
  ]);
  assert.match(layoutInsertSql(layout), /"id":"boulder"/);
  assert.match(layoutInsertSql(layout), /"id":"rubble"/);
}

{
  const layout = expectImport({
    width: 4,
    height: 2,
    rooms: [1, 1, 2, 2, 1, 1, 2, 2],
    characters: ["A", "B", "C", "V"],
    marks: [{ r: 1, c: 1, confirmed: null, blocked: false, pencil: [2, 0] }],
  }, { fallbackTitle: "Flat rooms" });
  assert.equal(layout.title, "Flat rooms");
  assert.deepEqual(layout.walls, ["v,0,1", "v,1,1"]);
  assert.deepEqual(layout.marks, [{ r: 1, c: 1, confirmed: null, blocked: false, pencil: [0, 2] }]);
}

{
  const layout = expectImport({
    layout: {
      title: "Wrapped",
      width: 3,
      height: 2,
      characters: ["Ann", "Bo", "V"],
      walls: ["h,0,1"],
      objects: [{ r: 1, c: 0, id: "plant" }, { r: 1, c: 0, id: "statue" }],
    },
  });
  assert.equal(layout.title, "Wrapped");
  assert.deepEqual(layout.objects, [{ r: 1, c: 0, id: "statue" }]);
  assert.deepEqual(layout.characters, ["Ann", "Bo", "V"]);
}

{
  const layout = expectImport({
    width: "5",
    height: "2",
    rooms: ["living room,living room,study,study,study", "living room,living room,study,study,study"],
  });
  assert.equal(layout.width, 5);
  assert.deepEqual(layout.walls, ["v,0,1", "v,1,1"]);
}

expectReject({ width: 1, height: 3, walls: [] }, /Width must be an integer from 2 to 30/);
expectReject({ width: 31, height: 24, walls: [] }, /Width must be an integer from 2 to 30/);
expectReject({ width: 24, height: 31, walls: [] }, /Height must be an integer from 2 to 30/);
expectReject({ rooms: Array.from({ length: 31 }, () => "A".repeat(24)) }, /Room map height must be from 2 to 30/);
expectReject({ rooms: ["AB", "ABC"] }, /row 2/);

{
  const rooms = Array.from({ length: 24 }, (_, r) => (r < 12 ? "A" : "B").repeat(24));
  const layout = expectImport({
    title: "Vol3 #80",
    rooms,
    windows: ["h,11,0"],
    objects: [
      { r: 0, c: 0, id: "table" },
      { r: 23, c: 23, id: "tree" },
    ],
  });
  assert.equal(layout.width, 24);
  assert.equal(layout.height, 24);
  assert.equal(layout.characters.length, 24);
  assert.ok(layout.walls.includes("h,11,1"));
  assert.deepEqual(layout.windows, ["h,11,0"]);
  assert.deepEqual(layout.objects, [
    { r: 0, c: 0, id: "table" },
    { r: 23, c: 23, id: "tree" },
  ]);
}

{
  const layout = expectImport({ title: "Thirty", width: 30, height: 30, walls: [] });
  assert.equal(layout.width, 30);
  assert.equal(layout.height, 30);
  assert.equal(layout.characters.length, 26);
}
expectReject({ width: 3, height: 2, walls: ["h,9,0"] }, /outside the grid/);
expectReject({ width: 3, height: 2, walls: [{ from: [0, 0], to: [1, 1] }] }, /adjacent/);
expectReject({ width: 3, height: 2, objects: [{ r: 0, c: 0, id: "Not an id!!" }] }, /Invalid object id/);
expectReject({ rooms: ["AB", "AB"], width: 3 }, /width is 3/);
expectReject({}, /Width must be an integer/);

{
  const layout = expectImport({
    title: "Yard",
    width: 3,
    height: 2,
    objects: [
      { r: 0, c: 1, type: "Crate" },
      { r: 1, c: 2, kind: "bush" },
    ],
    obstacleMap: [
      ["Horse", ".", "Bush"],
      ["-", "", "crate"],
    ],
  });
  assert.deepEqual(layout.objects, [
    { r: 0, c: 0, id: "horse" },
    { r: 0, c: 1, id: "crate" },
    { r: 0, c: 2, id: "bush" },
    { r: 1, c: 2, id: "bush" },
  ]);
  assert.match(layoutInsertSql(layout), /"id":"horse"/);
  assert.match(layoutInsertSql(layout), /"id":"crate"/);
  assert.match(layoutInsertSql(layout), /"id":"bush"/);
}

{
  const layout = expectImport({
    title: "Register",
    width: 2,
    height: 2,
    walls: ["h,0,0", "h,0,1"],
    windows: ["h,0,1"],
    objects: [{ r: 0, c: 0, type: "cashRegister" }, { r: 0, c: 1, id: "register" }],
  });
  assert.deepEqual(layout.walls, ["h,0,0"]);
  assert.deepEqual(layout.windows, ["h,0,1"]);
  assert.deepEqual(layout.objects, [
    { r: 0, c: 0, id: "cash-register" },
    { r: 0, c: 1, id: "cash-register" },
  ]);
}

{
  const layout = expectImport({
    title: "Dock",
    width: 3,
    height: 2,
    objects: [
      { r: 0, c: 1, id: "ship" },
      { r: 1, c: 2, type: "Barrel" },
    ],
  });
  assert.deepEqual(layout.objects, [
    { r: 0, c: 1, id: "ship" },
    { r: 1, c: 2, id: "barrel" },
  ]);
  assert.match(layoutInsertSql(layout), /"id":"ship"/);
  assert.match(layoutInsertSql(layout), /"id":"barrel"/);
}

{
  const layout = expectImport({
    id: "saved-layout-id",
    title: "Not an update",
    width: 3,
    height: 2,
    objects: [
      { r: 0, c: 1, id: "barrel" },
      { r: 0, c: 0, id: "ship" },
      { r: 0, c: 1, id: "ship" },
      { r: 0, c: 2, id: "ship" },
    ],
  });
  assert.equal(layout.id, undefined, "import does not keep a saved layout id");
  assert.deepEqual(layout.objects, [
    { r: 0, c: 0, id: "ship" },
    { r: 0, c: 1, id: "ship" },
    { r: 0, c: 1, id: "barrel" },
    { r: 0, c: 2, id: "ship" },
  ]);
}

{
  const replaced = expectImport({
    title: "No stack",
    width: 2,
    height: 2,
    objects: [
      { r: 0, c: 0, id: "chair" },
      { r: 0, c: 0, id: "barrel" },
      { r: 0, c: 1, id: "car" },
      { r: 0, c: 1, id: "crate" },
      { r: 1, c: 0, id: "horse" },
      { r: 1, c: 0, id: "bush" },
      { r: 1, c: 1, id: "bed" },
      { r: 1, c: 1, id: "chair" },
    ],
  });
  assert.deepEqual(replaced.objects, [
    { r: 0, c: 0, id: "barrel" },
    { r: 0, c: 1, id: "crate" },
    { r: 1, c: 0, id: "bush" },
    { r: 1, c: 1, id: "chair" },
  ]);
}

{
  const row = [
    { feature: "ship", cover: null },
    { feature: "ship", cover: null },
    { feature: "ship", cover: null },
  ];
  applyMapItem(row[1], "barrel", { toggle: true });
  assert.equal(row[0].feature, "ship");
  assert.deepEqual(row[1], { feature: "ship", cover: "barrel" });
  assert.equal(row[2].feature, "ship");
  assert.equal(cellShowsItem(row[0], "ship") && cellShowsItem(row[1], "ship") && cellShowsItem(row[2], "ship"), true);
  assert.equal(cellShowsItem(row[1], "barrel"), true);
  assert.equal(objectBlocksCell(row[1]), true);
  assert.equal(objectBlocksCell(row[0]), false);
  assert.equal(objectBlocksCell(row[2]), false);
  assert.deepEqual(paintPlan(row[1]), { kind: "stack", base: "ship", cover: "barrel", blocked: true });
  assert.equal(paintPlan(row[0]).kind, "furniture");
  assert.equal(eraseTopLayer(row[1]), "obstacle");
  assert.deepEqual(row[1], { feature: "ship", cover: null });
  assert.equal(cellShowsItem(row[1], "ship"), true);
  assert.equal(objectBlocksCell(row[1]), false);
  assert.equal(eraseTopLayer(row[1]), "base");
  assert.equal(row[1].feature, null);
  assert.equal(eraseTopLayer({ feature: "chair", cover: null }), null);
  assert.equal(eraseTopLayer({ feature: "car", cover: null }), null);
  assert.equal(eraseTopLayer({ feature: "horse", cover: null }), null);
  assert.equal(eraseTopLayer({ feature: "barrel", cover: null }), null);
}

for (const base of ["bed", "carpet", "oil-slick", "ship"]) {
  const covered = { feature: base, cover: null };
  applyMapItem(covered, "barrel", { toggle: false });
  assert.deepEqual(covered, { feature: base, cover: "barrel" }, `${base} keeps the obstacle on top`);
  const under = { feature: "barrel", cover: null };
  applyMapItem(under, base, { toggle: false });
  assert.deepEqual(under, { feature: base, cover: "barrel" }, `${base} stretches under a lone obstacle`);
  assert.equal(objectBlocksCell({ feature: base, cover: null }), false);
}

for (const id of ["car", "horse"]) {
  const onBase = { feature: "ship", cover: null };
  applyMapItem(onBase, id, { toggle: true });
  assert.deepEqual(onBase, { feature: id, cover: null }, `${id} replaces a ship`);
  const onObstacle = { feature: "barrel", cover: null };
  applyMapItem(onObstacle, id, { toggle: false });
  assert.deepEqual(onObstacle, { feature: id, cover: null }, `${id} does not hide under a barrel`);
  const bare = { feature: id, cover: null };
  applyMapItem(bare, "barrel", { toggle: true });
  assert.deepEqual(bare, { feature: "barrel", cover: null }, `a barrel replaces ${id}`);
  const under = { feature: id, cover: null };
  applyMapItem(under, "ship", { toggle: false });
  assert.deepEqual(under, { feature: "ship", cover: null }, `a ship replaces ${id}`);
  assert.equal(objectBlocksCell({ feature: id, cover: null }), false);
}

{
  const chairOnShip = { feature: "ship", cover: null };
  applyMapItem(chairOnShip, "chair", { toggle: false });
  assert.deepEqual(chairOnShip, { feature: "ship", cover: "chair" });
  assert.equal(objectBlocksCell(chairOnShip), false);
  assert.deepEqual(paintPlan(chairOnShip), { kind: "stack", base: "ship", cover: "chair", blocked: false });
  assert.equal(cellShowsItem(chairOnShip, "ship"), true);
  assert.equal(cellShowsItem(chairOnShip, "chair"), true);
  assert.equal(applyMapItem(chairOnShip, "chair", { toggle: false }).changed, false);
  assert.equal(applyMapItem(chairOnShip, "ship", { toggle: true }).changed, false);
  assert.deepEqual(chairOnShip, { feature: "ship", cover: "chair" });
  assert.equal(eraseTopLayer(chairOnShip), "cover");
  assert.deepEqual(chairOnShip, { feature: "ship", cover: null });
  assert.equal(eraseTopLayer(chairOnShip), "base");

  const loneChair = { feature: "chair", cover: null };
  applyMapItem(loneChair, "barrel", { toggle: true });
  assert.deepEqual(loneChair, { feature: "barrel", cover: null }, "a barrel replaces a lone chair");
  const chairBare = { feature: "chair", cover: null };
  applyMapItem(chairBare, "ship", { toggle: false });
  assert.deepEqual(chairBare, { feature: "ship", cover: "chair" }, "a ship stretches under a chair");
  assert.equal(objectBlocksCell(chairBare), false);
}

{
  const row = [
    { feature: "ship", cover: null },
    { feature: "ship", cover: null },
    { feature: null, cover: null },
  ];
  for (const cell of row) applyMapItem(cell, "bed", { toggle: false });
  assert.deepEqual(row[0], { feature: "ship", cover: "bed" });
  assert.deepEqual(row[1], { feature: "ship", cover: "bed" });
  assert.deepEqual(row[2], { feature: "bed", cover: null });
  assert.equal(cellShowsItem(row[0], "ship") && cellShowsItem(row[1], "ship"), true);
  assert.equal(cellShowsItem(row[0], "bed") && cellShowsItem(row[1], "bed") && cellShowsItem(row[2], "bed"), true);
  assert.equal(objectBlocksCell(row[0]), false);
  assert.equal(objectBlocksCell(row[2]), false);
  assert.deepEqual(paintPlan(row[1]), { kind: "stack", base: "ship", cover: "bed", blocked: false });
  assert.equal(eraseTopLayer(row[1]), "cover");
  assert.deepEqual(row[1], { feature: "ship", cover: null });
  assert.equal(cellShowsItem(row[1], "ship"), true);
  assert.equal(eraseTopLayer(row[1]), "base");
  const underBed = { feature: "bed", cover: null };
  applyMapItem(underBed, "ship", { toggle: false });
  assert.deepEqual(underBed, { feature: "ship", cover: "bed" });
}

{
  const oneTop = { feature: "ship", cover: "barrel" };
  applyMapItem(oneTop, "chair", { toggle: false });
  assert.deepEqual(oneTop, { feature: "ship", cover: "chair" });
  applyMapItem(oneTop, "bed", { toggle: false });
  assert.deepEqual(oneTop, { feature: "ship", cover: "bed" });
  applyMapItem(oneTop, "crate", { toggle: false });
  assert.deepEqual(oneTop, { feature: "ship", cover: "crate" });
  assert.equal(objectBlocksCell(oneTop), true);
  assert.equal(paintPlan(oneTop).blocked, true);
}

for (const base of ["bed", "carpet", "oil-slick"]) {
  const cell = { feature: base, cover: null };
  applyMapItem(cell, "chair", { toggle: false });
  assert.deepEqual(cell, { feature: "chair", cover: null }, `a chair replaces ${base}`);
}

{
  const carpet = { feature: "carpet", cover: null };
  applyMapItem(carpet, "ship", { toggle: false });
  assert.deepEqual(carpet, { feature: "ship", cover: null });
  const slick = { feature: "oil-slick", cover: null };
  applyMapItem(slick, "ship", { toggle: false });
  assert.deepEqual(slick, { feature: "ship", cover: null });
  const chairOnShip = { feature: "ship", cover: "chair" };
  applyMapItem(chairOnShip, "carpet", { toggle: false });
  assert.deepEqual(chairOnShip, { feature: "carpet", cover: null });
  const bedOnShip = { feature: "ship", cover: "bed" };
  applyMapItem(bedOnShip, "oil-slick", { toggle: false });
  assert.deepEqual(bedOnShip, { feature: "oil-slick", cover: null });
  const barrelOnShip = { feature: "ship", cover: "barrel" };
  applyMapItem(barrelOnShip, "carpet", { toggle: false });
  assert.deepEqual(barrelOnShip, { feature: "carpet", cover: "barrel" });
}

{
  const cell = { feature: "barrel", cover: null };
  const layout = { feature: "barrel", cover: null };
  assert.equal(applyGuestShipCell(cell, layout, false), true);
  assert.deepEqual(cell, { feature: "ship", cover: "barrel" });
  assert.equal(isGuestShip(cell, layout.feature), true);
  assert.equal(applyGuestShipCell(cell, layout, true), true);
  assert.deepEqual(cell, { feature: "barrel", cover: null });
  const layoutShip = { feature: "ship", cover: "barrel" };
  assert.equal(applyGuestShipCell(layoutShip, { feature: "ship", cover: "barrel" }, true), false);
  assert.equal(layoutShip.feature, "ship");
  assert.equal(layoutShip.cover, "barrel");
  for (const feature of ["chair", "bed", "barrel"]) {
    const occupied = { feature, cover: null };
    const layout = { feature, cover: null };
    assert.equal(applyGuestShipCell(occupied, layout, false), true);
    assert.deepEqual(occupied, { feature: "ship", cover: feature });
    assert.equal(isGuestShip(occupied, layout.feature), true);
    assert.equal(objectBlocksCell(occupied), feature === "barrel");
    assert.equal(applyGuestShipCell(occupied, layout, true), true);
    assert.deepEqual(occupied, layout);
  }
  for (const feature of ["car", "horse", "carpet", "oil-slick"]) {
    const occupied = { feature, cover: null };
    assert.equal(applyGuestShipCell(occupied, { feature, cover: null }, true), false);
    assert.equal(occupied.feature, feature);
  }
  const stackedBed = { feature: "bed", cover: "crate" };
  assert.equal(applyGuestShipCell(stackedBed, { feature: "bed", cover: "crate" }, true), false);
  assert.deepEqual(stackedBed, { feature: "bed", cover: "crate" });
  const layoutChairShip = { feature: "ship", cover: "chair" };
  assert.equal(applyGuestShipCell(layoutChairShip, { feature: "ship", cover: "chair" }, true), false);
  assert.deepEqual(layoutChairShip, { feature: "ship", cover: "chair" });
}

assert.deepEqual(mergeObjectList([
  { r: 1, c: 1, id: "ship" },
  { r: 1, c: 1, id: "barrel" },
  { r: 1, c: 1, id: "crate" },
]), [
  { r: 1, c: 1, id: "ship" },
  { r: 1, c: 1, id: "crate" },
]);

assert.deepEqual(mergeObjectList([
  { r: 0, c: 0, id: "chair" },
  { r: 0, c: 0, id: "ship" },
  { r: 0, c: 1, id: "bed" },
  { r: 0, c: 1, id: "ship" },
  { r: 0, c: 2, id: "ship" },
  { r: 0, c: 2, id: "bed" },
  { r: 1, c: 0, id: "bed" },
  { r: 1, c: 0, id: "chair" },
]), [
  { r: 0, c: 0, id: "ship" },
  { r: 0, c: 0, id: "chair" },
  { r: 0, c: 1, id: "ship" },
  { r: 0, c: 1, id: "bed" },
  { r: 0, c: 2, id: "ship" },
  { r: 0, c: 2, id: "bed" },
  { r: 1, c: 0, id: "chair" },
]);

{
  const layout = expectImport({
    id: "saved-layout-id",
    title: "Cabin",
    width: 3,
    height: 2,
    objects: [
      { r: 0, c: 0, id: "chair" },
      { r: 0, c: 0, id: "ship" },
      { r: 0, c: 1, id: "ship" },
      { r: 0, c: 1, id: "bed" },
      { r: 0, c: 2, id: "bed" },
      { r: 1, c: 0, id: "barrel" },
      { r: 1, c: 0, id: "ship" },
    ],
  });
  assert.equal(layout.id, undefined, "import does not keep a saved layout id");
  assert.deepEqual(layout.objects, [
    { r: 0, c: 0, id: "ship" },
    { r: 0, c: 0, id: "chair" },
    { r: 0, c: 1, id: "ship" },
    { r: 0, c: 1, id: "bed" },
    { r: 0, c: 2, id: "bed" },
    { r: 1, c: 0, id: "ship" },
    { r: 1, c: 0, id: "barrel" },
  ]);
}

const mapBranch = page.slice(page.indexOf("if (action === 'map-toggle'"), page.indexOf("if (action === 'pencil-toggle'"));
assert.match(mapBranch, /if \(!canEditLayout\(\)\)/);
assert.match(mapBranch, /guestShipMode\(\)/);
assert.match(mapBranch, /return applyGuestShip/);
assert.ok(mapBranch.indexOf("applyGuestShip") < mapBranch.indexOf("applyMapItem"));
assert.match(page, /stacked-open/);
assert.match(page, /plan\.kind === 'stack' && plan\.blocked/);

{
  const layout = expectImport({ title: "O'Hare", width: 2, height: 2, walls: [] });
  const sql = layoutInsertSql(layout, { id: "fixed-id", now: "2026-10-08T12:00:00.000Z" });
  assert.match(sql, /O''Hare/);
  assert.match(sql, /'fixed-id'/);
  assert.match(sql, /'2026-10-08T12:00:00.000Z'/);
  assert.match(sql, /INSERT INTO layouts/);
}

const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
assert.match(html, /id="importLayoutBtn"/);
assert.match(html, /layout-import\.js/);

function runCli(args) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, ["scripts/import-layout.mjs", ...args], { cwd: root });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk) => { stdout += chunk; });
    child.stderr.on("data", (chunk) => { stderr += chunk; });
    child.on("close", (status) => resolve({ status, stdout, stderr }));
  });
}

{
  const printed = await runCli(["examples/garden-path.json"]);
  assert.equal(printed.status, 0, printed.stderr);
  assert.equal(JSON.parse(printed.stdout).title, "Garden path");

  const sql = await runCli(["examples/garden-path.json", "--sql", "--title", "Renamed path"]);
  assert.equal(sql.status, 0, sql.stderr);
  assert.match(sql.stdout, /Renamed path/);

  const remote = await runCli(["https://example.test/layout.json"]);
  assert.equal(remote.status, 1);
  assert.match(remote.stderr, /local JSON file/);
}

{
  const posted = [];
  const server = createServer((req, res) => {
    const chunks = [];
    req.on("data", (chunk) => chunks.push(chunk));
    req.on("end", () => {
      const body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
      posted.push({
        url: req.url,
        authorization: req.headers.authorization || "",
        cookie: req.headers.cookie || "",
        body,
      });
      if (req.url === "/api/session") {
        res.writeHead(200, {
          "content-type": "application/json",
          "set-cookie": "murdoku_session=session-from-cli; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=2592000",
        });
        res.end(JSON.stringify({ signedIn: true, email: "cli@example.com" }));
        return;
      }
      res.writeHead(201, { "content-type": "application/json" });
      res.end(JSON.stringify({ layout: { id: "posted-1", title: body.title } }));
    });
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  const result = await runCli([
    "examples/garden-path.json",
    "--post",
    `http://127.0.0.1:${port}`,
    "--key",
    "cli-key",
  ]);
  server.close();
  assert.equal(result.status, 0, result.stderr);
  assert.equal(posted.length, 2);
  assert.equal(posted[0].url, "/api/session");
  assert.equal(posted[0].authorization, "");
  assert.equal(posted[0].body.credential, "cli-key");
  assert.equal(posted[1].url, "/api/layouts");
  assert.equal(posted[1].authorization, "");
  assert.equal(posted[1].cookie, "murdoku_session=session-from-cli");
  assert.equal(posted[1].body.title, "Garden path");
  assert.equal(posted[1].body.objects[0].id, "tree");
  assert.equal(JSON.parse(result.stdout).layout.id, "posted-1");
}

console.log("layout import tests passed");
