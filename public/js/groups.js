// Who is flying with whom. Birds close enough to each other, directly or through others, form a group.
export const LINK = 1200;

export const points = g => g.reduce((s, b) => s + (b.pts || 0), 0);
/** `birds` is [{ id, x, z, pts }]. Returns groups, biggest first, and `main`: the biggest group of two or more. When the biggest are
 *  the same size, the one with the most points between them wins (`tie`). Null when that is level too, or everyone is on their own. */
export function groups(birds, link = LINK) {
  const left = new Set(birds), out = [];
  for (const b of birds) { if (!left.delete(b)) continue; const g = [b]; for (const a of g) for (const o of left) if (Math.hypot(a.x - o.x, a.z - o.z) < link) { left.delete(o); g.push(o); } out.push(g); }
  out.sort((a, b) => b.length - a.length || points(b) - points(a)); const [a, b] = out, tie = !!b && a.length === b.length, main = a?.length > 1 && !(tie && points(a) === points(b)) ? a : null;
  return { all: out, main, tie };
}
export const middle = g => ({ x: g.reduce((s, b) => s + b.x, 0) / g.length, y: g.reduce((s, b) => s + (b.y || 0), 0) / g.length, z: g.reduce((s, b) => s + b.z, 0) / g.length });
/** The bird others follow when the group is away from the shared route: whoever has been flying longest. */
export const leader = g => g.reduce((a, b) => a.n < b.n ? a : b);
