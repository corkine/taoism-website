import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import {
  compact,
  identity,
  merge,
  unpack,
  type Anchor,
  type Entry,
  type RecordsMap,
} from '../utils/record_merge';
import { getJson, putJson } from '../utils/webdav';
import type { WebDAVConfig } from '../types';

const uuid = () =>
  crypto.randomUUID?.() ??
  '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, (n) =>
    (+n ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (+n / 4)))).toString(16),
  );
const path = '/daoism_highlights.json';
export const useMarks = create(
  persist(() => ({ deviceId: uuid(), records: {} as RecordsMap, seq: 0, dirty: false, status: '' }), {
    name: 'daoism-highlights',
    partialize: ({ deviceId, records, dirty }) => ({ deviceId, records, dirty }),
  }),
);
const state = useMarks.getState;
export const collection = (records = state().records) => ({ schemaVersion: 1, records });
function commit(records: RecordsMap) {
  useMarks.setState({ records, seq: state().seq + 1, dirty: true });
}
export function importMarks(data: unknown) {
  commit(compact(merge(state().records, unpack(data))));
}
export function findMark(anchor: Anchor) {
  const key = identity(anchor);
  return Object.values(state().records).find((e) => e.value && identity(e.value) === key);
}
export function saveMark(a: Anchor, note?: string, remove = false) {
  const old = findMark(a);
  if (old && note === undefined && !remove) return old;
  const { deviceId, records } = state(),
    id = old?.id ?? uuid(),
    updatedAt = new Date().toISOString();
  const { bookId, chapterId, text, occurrence } = a;
  const entry: Entry = {
    id,
    deviceId,
    revision: (old?.revision ?? 0) + 1,
    updatedAt,
    deleted: remove,
    value: remove
      ? null
      : {
          bookId,
          chapterId,
          text,
          occurrence,
          createdAt: old?.value.createdAt ?? updatedAt,
          note: note?.trim() || null,
        },
  };
  if (old || !remove) commit({ ...records, [id]: entry });
  return entry;
}
let running = false,
  queued: WebDAVConfig | undefined;
export async function syncMarks(cfg: WebDAVConfig) {
  if (running) {
    queued = cfg;
    return;
  }
  running = true;
  useMarks.setState({ status: '划线同步中…' });
  try {
    const { records, seq } = state();
    let conditional = true;
    for (let retry = 0; retry <= 2; retry++) {
      const remote = await getJson(cfg, path);
      const server = remote ? unpack(remote.data) : {};
      // Merge keeps the first record on ties. Compaction only replaces changed records.
      const result = compact(merge(server, records));
      if (Object.keys(result).some((id) => result[id] !== server[id])) {
        const headers: Record<string, string> = {};
        if (conditional) {
          if (!remote) headers['If-None-Match'] = '*';
          else if (remote.etag && !remote.etag.startsWith('W/')) headers['If-Match'] = remote.etag;
        }
        const code = await putJson(cfg, path, collection(result), headers);
        if (code === 412) continue;
        if (code === 501 && Object.keys(headers).length) {
          conditional = false;
          retry--;
          continue;
        }
        if (code < 200 || code >= 300) throw Error('上传失败 ' + code);
      }
      // Rebase in-flight edits on the new revisions before the next upload.
      const latest = state(),
        next = { ...result };
      if (latest.seq !== seq) {
        for (const [id, e] of Object.entries(latest.records)) {
          if (e !== records[id])
            next[id] = { ...e, revision: Math.max(e.revision, (result[id]?.revision ?? 0) + 1) };
        }
      }
      useMarks.setState({
        records: next,
        dirty: latest.seq !== seq,
        status: latest.seq === seq ? '划线已同步' : '划线有新修改待同步',
      });
      return;
    }
    throw Error('版本冲突，请重试');
  } catch (e) {
    useMarks.setState({ status: '划线同步失败：' + (e instanceof Error ? e.message : String(e)) });
  } finally {
    running = false;
    if (queued) {
      const cfg = queued;
      queued = undefined;
      void syncMarks(cfg);
    }
  }
}
