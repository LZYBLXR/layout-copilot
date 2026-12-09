'use strict';
/**
 * geometry.js — tiny 2D helpers. All coordinates are in mil (the unit the EDA API reports),
 * distances are converted to mm only at the reporting boundary.
 */

const MIL_PER_MM = 39.3700787;
const toMm = (mil) => mil / MIL_PER_MM;
const toMil = (mm) => mm * MIL_PER_MM;

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

/** Shortest distance between two segments (or from a point to a segment when b is a point). */
function segmentDistance(ax, ay, bx, by, cx, cy, dx, dy) {
  const d1 = pointSegmentDistance(ax, ay, cx, cy, dx, dy);
  const d2 = pointSegmentDistance(bx, by, cx, cy, dx, dy);
  const d3 = pointSegmentDistance(cx, cy, ax, ay, bx, by);
  const d4 = pointSegmentDistance(dx, dy, ax, ay, bx, by);
  return Math.min(d1, d2, d3, d4);
}

function pointSegmentDistance(px, py, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy;
  if (len2 === 0) return dist(px, py, ax, ay);
  let t = ((px - ax) * dx + (py - ay) * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  return dist(px, py, ax + t * dx, ay + t * dy);
}

function segmentIntersects(a, b) {
  const [ax, ay, bx, by] = a;
  const [cx, cy, dx, dy] = b;
  const d = (bx - ax) * (dy - cy) - (by - ay) * (dx - cx);
  if (Math.abs(d) < 1e-9) return false;
  const t = ((cx - ax) * (dy - cy) - (cy - ay) * (dx - cx)) / d;
  const u = ((cx - ax) * (by - ay) - (cy - ay) * (bx - ax)) / d;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1;
}

/** Bounding box of a segment, padded by half width, used to prune O(n²) pair checks. */
function segBox(s, pad = 0) {
  return {
    minX: Math.min(s.x1, s.x2) - s.width / 2 - pad,
    maxX: Math.max(s.x1, s.x2) + s.width / 2 + pad,
    minY: Math.min(s.y1, s.y2) - s.width / 2 - pad,
    maxY: Math.max(s.y1, s.y2) + s.width / 2 + pad,
  };
}

function boxOverlap(a, b) {
  return a.minX <= b.maxX && b.minX <= a.maxX && a.minY <= b.maxY && b.minY <= a.maxY;
}

module.exports = { MIL_PER_MM, toMm, toMil, dist, segmentDistance, pointSegmentDistance, segmentIntersects, segBox, boxOverlap };