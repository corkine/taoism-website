export type Anchor = { bookId: string; chapterId: number; text: string; occurrence: number };
export type Highlight = Anchor & { note: string | null; createdAt: string };
export type Entry = {
  id: string;
  revision: number;
  deviceId: string;
  updatedAt: string;
  deleted: boolean;
  value: Highlight | null;
};
export type RecordsMap = Record<string, Entry>;
export const norm = (s: string) => s.replace(/\s/g, '');
export const identity = (a: Anchor) => JSON.stringify([a.bookId, a.chapterId, norm(a.text), a.occurrence]);
export function indexText(raw: string) {
  const map: number[] = [];
  for (let i = 0; i < raw.length; i++) if (!/\s/.test(raw[i])) map.push(i);
  const body = norm(raw);
  function locate(a: Anchor) {
    const target = norm(a.text);
    if (!target) return null;
    let pos = -1;
    for (let i = 0; i <= a.occurrence; i++) {
      pos = body.indexOf(target, pos + 1);
      if (pos < 0) return null;
    }
    return { start: map[pos], end: map[pos + target.length - 1] + 1 };
  }
  function select(start: number, end: number) {
    const text = raw.slice(start, end).trim(),
      target = norm(text);
    if (!target) return null;
    const at = norm(raw.slice(0, start)).length;
    let occurrence = 0,
      pos = body.indexOf(target);
    while (pos >= 0 && pos < at) {
      occurrence++;
      pos = body.indexOf(target, pos + 1);
    }
    return pos === at ? { text, occurrence } : null;
  }
  function selectNormalized(start: number, target: string) {
    if (!target || !body.startsWith(target, start)) return null;
    return select(map[start], map[start + target.length - 1] + 1);
  }
  return { locate, select, selectNormalized };
}
export function unpack(data: any): RecordsMap {
  if (data?.schemaVersion > 1) throw Error('划线数据版本过高，请升级客户端');
  const r = data?.records;
  if (data?.schemaVersion !== 1 || !r || typeof r !== 'object' || Array.isArray(r))
    throw Error('划线文件损坏');
  for (const [id, e] of Object.entries<Entry>(r)) {
    const v = e?.value;
    if (
      !id ||
      e?.id !== id ||
      !Number.isSafeInteger(e.revision) ||
      e.revision < 1 ||
      typeof e.deviceId !== 'string' ||
      typeof e.updatedAt !== 'string' ||
      !Number.isFinite(Date.parse(e.updatedAt)) ||
      typeof e.deleted !== 'boolean' ||
      (e.deleted
        ? v !== null
        : !v ||
          typeof v.bookId !== 'string' ||
          !Number.isSafeInteger(v.chapterId) ||
          v.chapterId < 1 ||
          typeof v.text !== 'string' ||
          !norm(v.text) ||
          !Number.isSafeInteger(v.occurrence) ||
          v.occurrence < 0 ||
          typeof v.createdAt !== 'string' ||
          (v.note !== null && typeof v.note !== 'string'))
    )
      throw Error('划线记录损坏');
  }
  return r;
}
const cmp = (a: string, b: string) => (a === b ? 0 : a > b ? 1 : -1);
export function compare(a: Entry, b: Entry) {
  return (
    a.revision - b.revision ||
    cmp(a.updatedAt, b.updatedAt) ||
    Number(a.deleted) - Number(b.deleted) ||
    cmp(a.deviceId, b.deviceId) ||
    cmp(
      JSON.stringify(a.value && [identity(a.value), a.value.text, a.value.createdAt, a.value.note]),
      JSON.stringify(b.value && [identity(b.value), b.value.text, b.value.createdAt, b.value.note]),
    )
  );
}
export function merge(a: RecordsMap, b: RecordsMap) {
  const out = { ...a };
  for (const e of Object.values(b)) if (!Object.hasOwn(out, e.id) || compare(e, out[e.id]) > 0) out[e.id] = e;
  return out;
}
// Only compact after the complete ID union. Never use a local clock here.
export function compact(records: RecordsMap) {
  const out = { ...records },
    groups = new Map<string, Entry[]>();
  for (const id of Object.keys(records).sort()) {
    const e = records[id];
    if (!e.value) continue;
    const k = identity(e.value);
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(e);
  }
  for (const group of groups.values()) {
    if (group.length < 2) continue;
    const notes = new Set<string>();
    for (const e of group) if (e.value.note) notes.add(e.value.note);
    const stamp = {
      revision: Math.max(...group.map((e) => e.revision)) + 1,
      updatedAt: group
        .map((e) => e.updatedAt)
        .sort()
        .at(-1),
      deviceId: group[0].deviceId,
    };
    group.forEach(
      (e, i) =>
        (out[e.id] = {
          ...e,
          ...stamp,
          deleted: i > 0,
          value: i ? null : { ...e.value, note: [...notes].join('\n\n') || null },
        }),
    );
  }
  return out;
}
