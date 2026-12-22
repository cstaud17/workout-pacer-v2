// The order of a list of exercises, in a workout or a template: moving, supersets, and the warm-up
// group, which always stays together at the top. These change the items they are given.

export interface Item {
  id: string;
  warmup?: boolean;
  /** Items sharing a group are a superset. */
  group?: string;
}

const flag = (i: Item, warm: boolean) => {
  if (warm) i.warmup = true;
  else delete i.warmup;
};

/** The list as blocks: a superset is one block. */
export function blocks<T extends Item>(list: T[]): T[][] {
  const out: T[][] = [];
  const seen = new Set<string>();
  for (const i of list) {
    if (!i.group) out.push([i]);
    else if (!seen.has(i.group)) {
      seen.add(i.group);
      out.push(list.filter((x) => x.group === i.group));
    }
  }
  return out;
}

const blockOf = <T extends Item>(list: T[], i: T) => (i.group ? list.filter((x) => x.group === i.group) : [i]);

/** A superset needs two members; a lone one stops being one. */
export function dropLone<T extends Item>(list: T[]): T[] {
  for (const i of list) if (i.group && list.filter((x) => x.group === i.group).length < 2) delete i.group;
  return list;
}

/** Warm-ups first, supersets together. A superset is warm-up or not as a whole, going by its first exercise. */
export function tidyOrder<T extends Item>(list: T[]): T[] {
  const bs = blocks(dropLone(list));
  for (const b of bs) for (const i of b) flag(i, !!b[0]!.warmup);
  return [...bs.filter((b) => b[0]!.warmup), ...bs.filter((b) => !b[0]!.warmup)].flat();
}

/** Puts `id` (with its superset) into the warm-up group, at its end, or takes it out, to just after the group. */
export function setWarm<T extends Item>(list: T[], id: string, warm: boolean): T[] {
  const i = list.find((x) => x.id === id);
  if (!i || !!i.warmup === warm) return list;
  const b = blockOf(list, i);
  for (const x of b) flag(x, warm);
  const rest = list.filter((x) => !b.includes(x));
  rest.splice(rest.filter((x) => x.warmup).length, 0, ...b);
  return rest;
}

/**
 * Puts the items `ids` (one, or a whole superset) before or after the block holding `target`. They join
 * whichever side of the warm-up line `target` is on. One item moved out of its superset leaves it.
 */
export function moveItems<T extends Item>(list: T[], ids: string[], target: string, after: boolean): T[] {
  const t = list.find((x) => x.id === target);
  const moving = list.filter((x) => ids.includes(x.id));
  if (!t || !moving.length || ids.includes(target)) return list;
  const whole = moving[0]!.group && blockOf(list, moving[0]!).every((m) => ids.includes(m.id));
  if (!whole) for (const m of moving) delete m.group;
  for (const m of moving) flag(m, !!t.warmup);
  const rest = list.filter((x) => !ids.includes(x.id));
  const b = blockOf(rest, t);
  rest.splice(after ? rest.indexOf(b.at(-1)!) + 1 : rest.indexOf(b[0]!), 0, ...moving);
  return dropLone(rest);
}

/** Makes `a` a superset with `b`, after b's block and on b's side of the warm-up line. */
export function pairItems<T extends Item>(list: T[], a: string, b: string, newGroup: string): T[] {
  const x = list.find((i) => i.id === a), y = list.find((i) => i.id === b);
  if (!x || !y || a === b) return list;
  delete x.group;
  dropLone(list);
  const g = y.group ?? newGroup;
  y.group = g;
  const rest = list.filter((i) => i !== x);
  const members = rest.filter((i) => i.group === g);
  x.group = g;
  flag(x, !!y.warmup);
  rest.splice(rest.indexOf(members.at(-1)!) + 1, 0, x);
  return rest;
}

/**
 * Moves a block up or down past the next one still to do (finished ones are only a checkmark).
 * At the edge of the warm-up group, it steps across instead, unless the other side is finished.
 */
export function nudgeItems<T extends Item>(list: T[], id: string, dir: -1 | 1, full: (i: T) => boolean = () => false): T[] {
  const bs = blocks(list);
  const i = bs.findIndex((b) => b.some((x) => x.id === id));
  if (i < 0) return list;
  const warm = !!bs[i]![0]!.warmup;
  const ahead = dir < 0 ? bs.slice(0, i).reverse() : bs.slice(i + 1);
  const next = ahead.find((b) => !b.every(full));
  if (!next) {
    const near = ahead[0];
    return near && !!near[0]!.warmup === warm ? moveItems(list, bs[i]!.map((x) => x.id), near[0]!.id, dir > 0) : list;
  }
  if (!!next[0]!.warmup !== warm) return setWarm(list, id, !warm);
  return moveItems(list, bs[i]!.map((x) => x.id), next[0]!.id, dir > 0);
}
