// Who is flying with whom. Birds close enough to each other, directly or through others, form a group.
export const LINK = 850;

/** `birds` is [{ id, x, z }]. Returns groups, biggest first, and `main`: the one biggest group of two or more, or null when nobody has the majority. */
export function groups(birds, link = LINK) {
  const left = new Set(birds), out = [];
  for (const b of birds) { if (!left.delete(b)) continue; const g = [b]; for (const a of g) for (const o of left) if (Math.hypot(a.x - o.x, a.z - o.z) < link) { left.delete(o); g.push(o); } out.push(g); }
  out.sort((a, b) => b.length - a.length); const main = out[0]?.length > 1 && out[0].length > (out[1]?.length || 0) ? out[0] : null;
  return { all: out, main };
}
export const middle = g => ({ x: g.reduce((s, b) => s + b.x, 0) / g.length, y: g.reduce((s, b) => s + (b.y || 0), 0) / g.length, z: g.reduce((s, b) => s + b.z, 0) / g.length });
/** The bird others follow when the group is away from the wild geese: whoever has been flying longest. */
export const leader = g => g.reduce((a, b) => a.n < b.n ? a : b);
