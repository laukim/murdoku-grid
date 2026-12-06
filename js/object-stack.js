/**
 * One cell holds a single object, except a stacking base may sit under
 * one top item. Bases are ship, bed, carpet, and oil-slick.
 *
 * An obstacle may cover any base. A chair or a bed may cover a ship only.
 * That is still two layers: the ship stays the base, and the chair, bed, or
 * obstacle is the one item on top. A chair does not stack on a bed, carpet,
 * or oil slick. A chair, car, or horse still replaces the cell when it is
 * the only object there.
 *
 * `feature` is the only object, or the base when `cover` is set.
 * `cover` is the top item. It is never a third layer.
 */

export const FURNITURE_IDS = ["chair", "bed", "carpet", "car", "oil-slick", "horse", "ship"];
export const STACK_BASE_IDS = ["bed", "carpet", "oil-slick", "ship"];

const FURNITURE = new Set(FURNITURE_IDS);
const STACK_BASES = new Set(STACK_BASE_IDS);
const SHIP_FURNITURE_TOP = new Set(["chair", "bed"]);

export function isStackBase(id) {
  return STACK_BASES.has(id);
}

export function isObstacle(id) {
  return typeof id === "string" && id.length > 0 && !FURNITURE.has(id);
}

function isShipFurnitureTop(id) {
  return SHIP_FURNITURE_TOP.has(id);
}

export function cellShowsItem(cell, id) {
  if (!cell || !id) return false;
  return cell.feature === id || cell.cover === id;
}

export function objectBlocksCell(cell) {
  if (!cell) return false;
  if (cell.cover) return isObstacle(cell.cover);
  return isObstacle(cell.feature);
}

/**
 * Draw order for one cell. A stack paints the merged base, then the top item.
 * A chair or bed on a ship stays open. An obstacle on a base blocks that cell.
 * Other cells stay a single furniture or obstacle icon.
 */
export function paintPlan(cell) {
  const feature = cell?.feature ?? null;
  const cover = cell?.cover ?? null;
  if (isStackBase(feature) && cover) {
    return { kind: "stack", base: feature, cover, blocked: isObstacle(cover) };
  }
  if (isObstacle(feature)) return { kind: "obstacle", id: feature, blocked: true };
  if (feature) return { kind: "furniture", id: feature, blocked: false };
  return { kind: "empty", blocked: false };
}

/**
 * Editor place or stretch. `toggle` is a click; a drag passes false.
 * Returns whether the cell changed and whether it now blocks people.
 */
export function applyMapItem(cell, itemId, { toggle = false } = {}) {
  if (!cell || !itemId) return { changed: false, blocks: false };
  const selectedIsObstacle = isObstacle(itemId);
  const selectedIsBase = isStackBase(itemId);

  // Chair or bed on a ship: one top item. The ship stays the base.
  if (cell.feature === "ship" && isShipFurnitureTop(itemId)) {
    if (cell.cover === itemId) {
      if (!toggle) return { changed: false, blocks: false };
      cell.cover = null;
      return { changed: true, blocks: false };
    }
    cell.cover = itemId;
    return { changed: true, blocks: false };
  }

  if (selectedIsObstacle && isStackBase(cell.feature)) {
    if (cell.cover === itemId) {
      if (!toggle) return { changed: false, blocks: false };
      cell.cover = null;
      return { changed: true, blocks: false };
    }
    cell.cover = itemId;
    return { changed: true, blocks: true };
  }

  // A ship stretches under a lone chair or bed. That furniture stays on top.
  if (itemId === "ship" && isShipFurnitureTop(cell.feature) && !cell.cover) {
    cell.cover = cell.feature;
    cell.feature = "ship";
    return { changed: true, blocks: false };
  }

  // A stacking base stretches underneath a lone obstacle. The obstacle stays.
  if (selectedIsBase && isObstacle(cell.feature) && !cell.cover) {
    cell.cover = cell.feature;
    cell.feature = itemId;
    return { changed: true, blocks: true };
  }

  // The same base is already under a top item. Leave that merge whole.
  if (selectedIsBase && cell.feature === itemId && cell.cover) {
    return { changed: false, blocks: false };
  }

  if (cell.feature === itemId && !cell.cover) {
    if (!toggle) return { changed: false, blocks: false };
    cell.feature = null;
    return { changed: true, blocks: false };
  }

  // Another stacking base replaces the base. An obstacle already on top stays.
  // A chair or bed on a ship does not move onto a carpet, oil slick, or bed.
  if (selectedIsBase && isStackBase(cell.feature) && cell.feature !== itemId) {
    if (cell.cover && !isObstacle(cell.cover)) {
      cell.feature = itemId;
      cell.cover = null;
      return { changed: true, blocks: false };
    }
    cell.feature = itemId;
    return { changed: true, blocks: !!cell.cover };
  }

  // Chair, car, horse, and every other pair still replace the whole cell.
  const changed = cell.feature !== itemId || !!cell.cover;
  cell.feature = itemId;
  cell.cover = null;
  return { changed, blocks: selectedIsObstacle };
}

/**
 * Editor erase of a stacked cell. The top item comes off first: a chair,
 * a bed, or an obstacle. A later erase, once nothing is on top, removes
 * the stacking base. Chair, car, horse, and a lone obstacle return null
 * so erase can keep clearing marks without removing them.
 */
export function eraseTopLayer(cell) {
  if (!cell) return null;
  if (cell.cover && isStackBase(cell.feature)) {
    const removed = isObstacle(cell.cover) ? "obstacle" : "cover";
    cell.cover = null;
    return removed;
  }
  if (!cell.cover && isStackBase(cell.feature)) {
    cell.feature = null;
    return "base";
  }
  return null;
}

export function isGuestShip(cell, layoutFeature) {
  return !!cell && cell.feature === "ship" && layoutFeature !== "ship";
}

export function restoreGuestShipCell(cell, layout) {
  cell.feature = layout?.feature ?? null;
  cell.cover = layout?.cover ?? null;
}

function layoutAcceptsGuestShip(feature, cover) {
  if (cover != null) return false;
  if (feature == null) return true;
  return isObstacle(feature) || feature === "chair" || feature === "bed";
}

/**
 * Guest ships land on an empty cell or under a layout chair, bed, or obstacle.
 * They never replace a layout ship, carpet, car, horse, or a cell that already
 * has two objects. Removing one restores the layout cell.
 */
export function applyGuestShipCell(cell, layout, toggle) {
  if (!cell) return false;
  const layoutFeature = layout?.feature ?? null;
  const layoutCover = layout?.cover ?? null;
  if (isGuestShip(cell, layoutFeature)) {
    if (!toggle) return false;
    restoreGuestShipCell(cell, layout);
    return true;
  }
  if (!layoutAcceptsGuestShip(layoutFeature, layoutCover)) return false;
  if (layoutFeature == null && cell.feature != null) return false;
  if (layoutFeature == null) {
    cell.feature = "ship";
    cell.cover = null;
    return true;
  }
  cell.feature = "ship";
  cell.cover = layoutFeature;
  return true;
}

function layerRank(id) {
  if (id === "ship") return 0;
  if (isStackBase(id) || id === "chair") return 1;
  return 2;
}

export function compareStackedObjects(a, b) {
  if (a.r !== b.r) return a.r - b.r;
  if (a.c !== b.c) return a.c - b.c;
  return layerRank(a.id) - layerRank(b.id);
}

/** Collapse a list of { r, c, id } using the same place rules as the editor. */
export function mergeObjectList(items) {
  const cells = new Map();
  for (const item of items) {
    const key = `${item.r},${item.c}`;
    let cell = cells.get(key);
    if (!cell) {
      cell = { r: item.r, c: item.c, feature: null, cover: null };
      cells.set(key, cell);
    }
    applyMapItem(cell, item.id, { toggle: false });
  }
  const out = [];
  for (const cell of cells.values()) {
    if (cell.feature) out.push({ r: cell.r, c: cell.c, id: cell.feature });
    if (cell.cover) out.push({ r: cell.r, c: cell.c, id: cell.cover });
  }
  out.sort(compareStackedObjects);
  return out;
}
