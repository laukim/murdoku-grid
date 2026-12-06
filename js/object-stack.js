/**
 * One cell holds a single object, except a stacking base may sit under
 * one obstacle. Bases are ship, bed, carpet, and oil-slick. A chair, car,
 * horse, or second base still replaces the cell. An obstacle on a base
 * does not replace that base.
 *
 * `feature` is the only object, or the base when `cover` is set.
 * `cover` is the obstacle on top. It is never a second piece of furniture.
 */

export const FURNITURE_IDS = ["chair", "bed", "carpet", "car", "oil-slick", "horse", "ship"];
export const STACK_BASE_IDS = ["bed", "carpet", "oil-slick", "ship"];

const FURNITURE = new Set(FURNITURE_IDS);
const STACK_BASES = new Set(STACK_BASE_IDS);

export function isStackBase(id) {
  return STACK_BASES.has(id);
}

export function isObstacle(id) {
  return typeof id === "string" && id.length > 0 && !FURNITURE.has(id);
}

export function cellShowsItem(cell, id) {
  if (!cell || !id) return false;
  return cell.feature === id || cell.cover === id;
}

export function objectBlocksCell(cell) {
  if (!cell) return false;
  if (cell.cover) return true;
  return isObstacle(cell.feature);
}

/**
 * Draw order for one cell. A stack paints the merged base, then the obstacle.
 * Other cells stay a single furniture or obstacle icon.
 */
export function paintPlan(cell) {
  const feature = cell?.feature ?? null;
  const cover = cell?.cover ?? null;
  if (isStackBase(feature) && cover) {
    return { kind: "stack", base: feature, cover, blocked: true };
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

  if (selectedIsObstacle && isStackBase(cell.feature)) {
    if (cell.cover === itemId) {
      if (!toggle) return { changed: false, blocks: false };
      cell.cover = null;
      return { changed: true, blocks: false };
    }
    cell.cover = itemId;
    return { changed: true, blocks: true };
  }

  // A stacking base stretches underneath a lone obstacle. The obstacle stays.
  if (selectedIsBase && isObstacle(cell.feature) && !cell.cover) {
    cell.cover = cell.feature;
    cell.feature = itemId;
    return { changed: true, blocks: true };
  }

  // The same base is already under an obstacle. Leave that merge whole.
  if (selectedIsBase && cell.feature === itemId && cell.cover) {
    return { changed: false, blocks: false };
  }

  if (cell.feature === itemId && !cell.cover) {
    if (!toggle) return { changed: false, blocks: false };
    cell.feature = null;
    return { changed: true, blocks: false };
  }

  // Another stacking base replaces the base. An obstacle already on top stays.
  if (selectedIsBase && isStackBase(cell.feature) && cell.feature !== itemId) {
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
 * Editor erase of a stacked cell. The obstacle comes off first.
 * A later erase, once nothing is on top, removes the stacking base.
 * Chair, car, horse, and a lone obstacle return null so erase can keep
 * clearing marks without removing them.
 */
export function eraseTopLayer(cell) {
  if (!cell) return null;
  if (cell.cover && isStackBase(cell.feature)) {
    cell.cover = null;
    return "obstacle";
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

/**
 * Guest ships land on an empty cell or under a layout obstacle.
 * They never replace a layout ship, bed, chair, or other layout object.
 * Removing one restores the layout cell, including an obstacle that was on top.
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
  if (layoutFeature != null && !isObstacle(layoutFeature)) return false;
  if (layoutCover != null) return false;
  if (isObstacle(layoutFeature)) {
    cell.feature = "ship";
    cell.cover = layoutFeature;
    return true;
  }
  if (cell.feature != null) return false;
  cell.feature = "ship";
  cell.cover = null;
  return true;
}

export function compareStackedObjects(a, b) {
  if (a.r !== b.r) return a.r - b.r;
  if (a.c !== b.c) return a.c - b.c;
  return (isStackBase(a.id) ? 0 : 1) - (isStackBase(b.id) ? 0 : 1);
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
