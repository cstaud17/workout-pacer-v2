// The workout note format, one spec shared by two apps. Keep the two copies byte-identical:
//   Personal Terminal: src/modules/workouts/core/note.ts
//   Workout Pacer:     src/core/noteFormat.ts
// The format is written down in the vault's CLAUDE.md, section "Workout notes".
// Pure: no DOM, no fs, no dependencies.

export type Eol = "\n" | "\r\n";
export type NextHint = "up" | "same" | "down";

/** The file's line ending, from its first line break (LF if it has none). */
export function eolOf(text: string): Eol {
  const i = text.indexOf("\n");
  return i > 0 && text[i - 1] === "\r" ? "\r\n" : "\n";
}

// ---------- set cells ----------

/** The right side's value, when it differed from the left (the left is in `reps`, `sec` or `dist`). */
export interface RightSide { reps?: number; sec?: number; dist?: number }

/** One set cell, read as well as it can be. `raw` is always kept; unknown shapes have only `raw`. */
export interface Cell {
  raw: string;
  weight?: number;
  kg?: boolean;
  /** "BW x 12", "None x 10" */
  bw?: boolean;
  reps?: number;
  sec?: number;
  dist?: number;
  distUnit?: "yd" | "m";
  /** `40 x L10 / R8`: left and right differed. Weight is shared by both sides. */
  right?: RightSide;
}

const TIME = String.raw`(\d+(?:\.\d+)?)\s*s(?:ec)?|(\d+):([0-5]\d)`;
const timeSec = (m: RegExpExecArray, i: number): number => (m[i] !== undefined ? Number(m[i]) : Number(m[i + 1]) * 60 + Number(m[i + 2]));
const DIST = String.raw`(\d+(?:\.\d+)?)\s*(yd|m)`;

/** The part before ` x `: a weight (`67.5`, `20kg`, `EZ bar + 20`) or bodyweight. False if it has no number. */
function readWeight(left: string, c: Cell): boolean {
  if (/^(bw|none|body ?weight)$/i.test(left)) { c.bw = true; return true; }
  const w = /(\d+(?:\.\d+)?)\s*(kg)?/i.exec(left);
  if (!w) return false;
  c.weight = Number(w[1]);
  if (w[2]) c.kg = true;
  return true;
}

/** One side's value: reps (`10`), a time (`30s`, `1:30`) or a distance (`40yd`). */
function readSide(s: string): RightSide | null {
  let m: RegExpExecArray | null;
  if ((m = /^(\d+)$/.exec(s))) return { reps: Number(m[1]) };
  if ((m = new RegExp(`^(?:${TIME})$`, "i").exec(s))) return { sec: timeSec(m, 1) };
  if ((m = new RegExp(`^${DIST}$`, "i").exec(s))) return { dist: Number(m[1]) };
  return null;
}

/**
 * Cells look like `67.5 x 15` (weight x reps; `20s x 8` is a pair of 20s), `BW x 12`, `12` (reps),
 * `30s` / `1:30` (time), `40yd` / `100m 1:30` (distance, with an optional time), `20kg x 10`,
 * `50 x 40yd` (weight x distance), `25 x 45s` (weight x time), and with sides that differed
 * `40 x L10 / R8`, `L30s / R25s`, `50 x L40yd / R30yd`.
 */
export function parseCell(text: string): Cell {
  const s = text.trim();
  const c: Cell = { raw: s };
  if (!s) return c;
  let m: RegExpExecArray | null;
  if ((m = /^(\d+)$/.exec(s))) { c.reps = Number(m[1]); return c; }
  // Left and right: `[weight x ]L<value> / R<value>`, both values of one kind.
  if ((m = /^(?:(.*?)\s*[x×]\s*)?L\s*(\S+?)\s*\/\s*R\s*(\S+)$/i.exec(s))) {
    const l = readSide(m[2]), r = readSide(m[3]);
    const kind = (v: RightSide) => Object.keys(v)[0];
    const lu = /(yd|m)$/i.exec(m[2])?.[1], ru = /(yd|m)$/i.exec(m[3])?.[1];
    if (l && r && kind(l) === kind(r) && (lu ?? "").toLowerCase() === (ru ?? "").toLowerCase() && (m[1] === undefined || readWeight(m[1].trim(), c))) {
      Object.assign(c, l);
      if (lu) c.distUnit = lu.toLowerCase() as "yd" | "m";
      c.right = r;
      return c;
    }
    return { raw: s };
  }
  if ((m = /^(.*?)\s*[x×]\s*(\d+)$/i.exec(s)) && m[1].trim()) {
    c.reps = Number(m[2]);
    readWeight(m[1].trim(), c);
    return c;
  }
  if ((m = new RegExp(`^(?:${TIME})$`, "i").exec(s))) { c.sec = timeSec(m, 1); return c; }
  if ((m = new RegExp(`^${DIST}(?:\\s+(?:${TIME}))?$`, "i").exec(s))) {
    c.dist = Number(m[1]);
    c.distUnit = m[2].toLowerCase() as "yd" | "m";
    if (m[3] !== undefined || m[4] !== undefined) c.sec = timeSec(m, 3);
    return c;
  }
  // Weight with a distance or a time: `50 x 40yd`, `50 x 40yd 45s`, `25 x 45s`.
  if ((m = new RegExp(`^(.*?)\\s*[x×]\\s*${DIST}(?:\\s+(?:${TIME}))?$`, "i").exec(s)) && readWeight(m[1].trim(), c)) {
    c.dist = Number(m[2]);
    c.distUnit = m[3].toLowerCase() as "yd" | "m";
    if (m[4] !== undefined || m[5] !== undefined) c.sec = timeSec(m, 4);
    return c;
  }
  if ((m = new RegExp(`^(.*?)\\s*[x×]\\s*(?:${TIME})$`, "i").exec(s)) && readWeight(m[1].trim(), { raw: "" })) {
    readWeight(m[1].trim(), c);
    c.sec = timeSec(m, 2);
    return c;
  }
  return { raw: s };
}

/** What a set cell is written from. */
export interface SetValues {
  weight?: number; kg?: boolean; reps?: number; sec?: number; dist?: number; distUnit?: "yd" | "m";
  /** The right side, written only when it differs from the left. */
  right?: RightSide;
}

const num = (n: number): string => String(Math.round(n * 100) / 100);

/** 45 → "45s", 90 → "1:30". */
export function formatTime(sec: number): string {
  const s = Math.round(sec);
  return s < 60 ? `${s}s` : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

export function formatCell(v: SetValues): string {
  const w = v.weight != null ? `${num(v.weight)}${v.kg ? "kg" : ""}` : null;
  const unit = v.distUnit ?? "m";
  const r = v.right;
  // Sides that differed: one kind of value on each side, the weight written once in front.
  if (r) {
    const pair = v.dist != null && r.dist != null && r.dist !== v.dist ? [`${num(v.dist)}${unit}`, `${num(r.dist)}${unit}`]
      : v.reps != null && r.reps != null && r.reps !== v.reps ? [`${v.reps}`, `${r.reps}`]
      : v.sec != null && r.sec != null && r.sec !== v.sec && v.dist == null ? [formatTime(v.sec), formatTime(r.sec)]
      : null;
    if (pair) {
      const front = w ?? (v.reps != null ? "BW" : null);
      return `${front ? `${front} x ` : ""}L${pair[0]} / R${pair[1]}`;
    }
  }
  if (v.dist != null) return `${w ? `${w} x ` : ""}${num(v.dist)}${unit}${v.sec ? ` ${formatTime(v.sec)}` : ""}`;
  if (v.reps != null) return `${w ?? "BW"} x ${v.reps}`;
  if (v.sec != null) return `${w ? `${w} x ` : ""}${formatTime(v.sec)}`;
  return w ?? "";
}

// ---------- the Notes column ----------

export interface RowNotes { comment: string; setNotes: Record<number, string>; next?: NextHint }

/** `Shoulder tight; S2: grip slipped; next: up` → comment, set notes, next hint. */
export function parseRowNotes(text: string): RowNotes {
  const out: RowNotes = { comment: "", setNotes: {} };
  const other: string[] = [];
  for (const part of text.split(";").map(p => p.trim()).filter(Boolean)) {
    let m: RegExpExecArray | null;
    if ((m = /^S(\d+):\s*(.*)$/i.exec(part))) out.setNotes[Number(m[1])] = m[2];
    else if ((m = /^next:\s*(up|same|down)$/i.exec(part))) out.next = m[1].toLowerCase() as NextHint;
    else other.push(part);
  }
  out.comment = other.join("; ");
  return out;
}

export function formatRowNotes(n: RowNotes): string {
  const parts = [n.comment.trim()];
  for (const k of Object.keys(n.setNotes).map(Number).sort((a, b) => a - b)) parts.push(`S${k}: ${n.setNotes[k]}`);
  if (n.next) parts.push(`next: ${n.next}`);
  return parts.map(cleanCell).filter(Boolean).join("; ");
}

// ---------- table rows ----------

/** A table line's cells, or null if it isn't a table line. */
export function splitRow(line: string): string[] | null {
  const s = line.replace(/\r$/, "").trim();
  if (!s.startsWith("|")) return null;
  let inner = s.slice(1);
  if (inner.endsWith("|")) inner = inner.slice(0, -1);
  return inner.split("|").map(c => c.trim());
}

const isSeparator = (cells: string[]): boolean => cells.length > 0 && cells.every(c => /^:?-+:?$/.test(c));

/** A cell can't hold a pipe or a line break. */
export function cleanCell(text: string): string {
  return text.replace(/[\r\n]+/g, " ").replace(/\|/g, "/").replace(/;/g, ",").trim();
}

/** `| a   | b |` with each cell padded to its column width (cells longer than the width just run on). */
export function formatRow(cells: string[], widths: number[] = []): string {
  return `| ${cells.map((c, i) => c.padEnd(widths[i] ?? 0)).join(" | ")} |`;
}

export const WARMUP_PREFIX = "Warm-up: ";

/** How exercises are matched across notes and apps: case, spaces and a warm-up prefix don't matter. */
export function exerciseKey(name: string): string {
  return name.replace(/^warm-?up:\s*/i, "").trim().replace(/\s+/g, " ").toLowerCase();
}

// ---------- the whole note ----------

export interface PropLine { key: string; value: string; line: number; raw: string }

export interface Row {
  /** 0-based line number and the line as it is in the file (without \r). */
  line: number;
  raw: string;
  /** Every cell, in column order. */
  cells: string[];
  exercise: string;
  warmup: boolean;
  target: string;
  /** One per "Set N" column. */
  sets: Cell[];
  notes: RowNotes;
}

export interface ParsedNote {
  eol: Eol;
  /** Top-level `key: value` lines of the frontmatter, quotes taken off the value. */
  props: Record<string, PropLine>;
  /** The frontmatter's closing `---` line (-1 if there is no frontmatter). */
  fmEnd: number;
  /** The Exercises table. */
  columns: string[];
  widths: number[];
  setCols: number[];
  exerciseCol: number;
  targetCol: number;
  notesCol: number;
  /** Rows with something in them. */
  rows: Row[];
  /** `## ` headings in order. */
  sections: { title: string; line: number }[];
  /** The `- ` lines under `## Notes` that have text. */
  notes: string[];
  /** `## Notes` is the note's last section, so a line can be appended to it. */
  notesLast: boolean;
}

const unquote = (v: string): string => {
  const t = v.trim();
  return t.length >= 2 && (t[0] === '"' || t[0] === "'") && t[t.length - 1] === t[0] ? t.slice(1, -1) : t;
};

export function parseNote(text: string): ParsedNote {
  const lines = text.split("\n").map(l => l.replace(/\r$/, ""));
  const out: ParsedNote = {
    eol: eolOf(text), props: {}, fmEnd: -1, columns: [], widths: [], setCols: [], exerciseCol: -1, targetCol: -1, notesCol: -1,
    rows: [], sections: [], notes: [], notesLast: false,
  };
  let i = 0;
  if (lines[0] === "---") {
    for (i = 1; i < lines.length && lines[i] !== "---"; i++) {
      const m = /^([A-Za-z][\w-]*):(?:\s(.*)|)$/.exec(lines[i]);
      if (m) out.props[m[1]] = { key: m[1], value: unquote(m[2] ?? ""), line: i, raw: lines[i] };
    }
    if (i < lines.length) out.fmEnd = i;
    i = out.fmEnd + 1;
  }
  let section = "";
  for (; i < lines.length; i++) {
    const l = lines[i];
    const h = /^##\s+(.*?)\s*$/.exec(l);
    if (h) { section = h[1]; out.sections.push({ title: section, line: i }); continue; }
    if (/^exercises$/i.test(section) && !out.columns.length) {
      const head = splitRow(l);
      const sep = head ? splitRow(lines[i + 1] ?? "") : null;
      if (head && sep && isSeparator(sep)) {
        out.columns = head;
        out.widths = sep.map(c => c.length);
        head.forEach((c, j) => {
          if (/^exercise$/i.test(c)) out.exerciseCol = j;
          else if (/^target$/i.test(c)) out.targetCol = j;
          else if (/^notes?$/i.test(c)) out.notesCol = j;
          else if (/^set\s*\d+$/i.test(c)) out.setCols.push(j);
        });
        if (out.exerciseCol < 0) out.exerciseCol = 0;
        for (i += 2; i < lines.length; i++) {
          const cells = splitRow(lines[i]);
          if (!cells) { i--; break; }
          if (cells.every(c => !c)) continue;
          const name = cells[out.exerciseCol] ?? "";
          out.rows.push({
            line: i, raw: lines[i], cells, exercise: name.replace(/^warm-?up:\s*/i, ""), warmup: /^warm-?up:/i.test(name),
            target: out.targetCol >= 0 ? cells[out.targetCol] ?? "" : "",
            sets: out.setCols.map(j => parseCell(cells[j] ?? "")),
            notes: parseRowNotes(out.notesCol >= 0 ? cells[out.notesCol] ?? "" : ""),
          });
        }
        continue;
      }
    }
    if (/^notes$/i.test(section)) {
      const m = /^[-*]\s+(.*\S)\s*$/.exec(l);
      if (m) out.notes.push(m[1]);
    }
  }
  const last = out.sections[out.sections.length - 1];
  out.notesLast = !!last && /^notes$/i.test(last.title);
  return out;
}

/** `A` or `Session A` → `A`; any other name as is. */
export function sessionLabel(name: string): string {
  const m = /^(?:session\s+)?([A-Z])$/i.exec(name.trim());
  return m ? m[1].toUpperCase() : name.trim();
}

/** `2026-12-10 Session A` for a lettered session, else `2026-12-10 <name>`. */
export function noteFileName(date: string, session: string): string {
  const s = session.replace(/[\\/:*?"<>|#^[\]]/g, "-").trim();
  return /^[A-Z]$/.test(s) ? `${date} Session ${s}` : `${date} ${s || "Workout"}`;
}

export const LOGGING_GUIDE = [
  "> [!info]- Logging guide",
  '> session: A, B, C, etc. | duration: minutes | energy: 1-5 | pain: anything that hurt, or "none"',
  "> Target: sets x reps | Sets: weight x reps (35x10), bodyweight (bwx12), time/distance (30s, 40yd), weight x time/distance (50 x 40yd), sides that differed (40 x L10 / R8)",
];

export interface NoteExercise { name: string; warmup?: boolean; target: string; sets: string[]; notes: string }

export interface NoteInput {
  date: string;
  session: string;
  duration?: number | string;
  energy?: number | string;
  pain?: string;
  pacerId?: string;
  exercises: NoteExercise[];
  mobility?: string[];
  notes?: string[];
}

/** A property value as written after `key: ` (quoted only when YAML would misread it). */
export const propValue = (v: number | string | undefined): string => {
  const s = v == null ? "" : String(v).replace(/[\r\n]+/g, " ").trim();
  return !s || /^[\w .,()/-]*$/.test(s) ? s : JSON.stringify(s);
};

/** A whole note, as Workout Pacer writes it. LF line endings (Obsidian keeps what it gets). */
export function buildNote(n: NoteInput): string {
  const setCount = Math.max(3, ...n.exercises.map(e => e.sets.length));
  const head = ["Exercise", "Target", ...Array.from({ length: setCount }, (_, i) => `Set ${i + 1}`), "Notes"];
  const body = n.exercises.map(e => [
    cleanCell((e.warmup ? WARMUP_PREFIX : "") + e.name), cleanCell(e.target),
    ...Array.from({ length: setCount }, (_, i) => cleanCell(e.sets[i] ?? "")), e.notes.replace(/[\r\n]+/g, " ").replace(/\|/g, "/").trim(),
  ]);
  const widths = head.map((h, j) => Math.max(3, h.length, ...body.map(r => r[j].length)));
  const prop = (key: string, v: number | string | undefined) => { const s = propValue(v); return s ? `${key}: ${s}` : `${key}:`; };
  const out = [
    "---", "type: workout", `date: ${n.date}`, prop("session", n.session), prop("duration", n.duration),
    prop("energy", n.energy), prop("pain", n.pain),
  ];
  if (n.pacerId) out.push(`pacer-id: ${n.pacerId}`);
  out.push("---", ...LOGGING_GUIDE, "", "## Exercises", formatRow(head, widths), formatRow(widths.map(w => "-".repeat(w)), widths));
  for (const r of body) out.push(formatRow(r, widths));
  out.push("", "## Mobility and Cardio");
  for (const m of n.mobility ?? []) out.push(`- ${m}`);
  out.push("", "## Notes");
  const notes = (n.notes ?? []).map(s => s.trim()).filter(Boolean);
  if (notes.length) for (const s of notes) out.push(`- ${s}`);
  else out.push("- ");
  return out.join("\n") + "\n";
}
