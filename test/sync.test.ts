import assert from 'node:assert/strict';
import { test } from 'node:test';
const memory = new Map<string, string>();
Object.defineProperty(globalThis, 'localStorage', {
  value: {
    getItem: (k: string) => memory.get(k) ?? null,
    setItem: (k: string, v: string) => memory.set(k, v),
    removeItem: (k: string) => memory.delete(k),
  },
});
const { saveMark, useMarks, syncMarks, collection, importMarks } = await import('../src/store/highlights');
const cfg = { url: 'https://example.test/', username: '', password: '' };
const a = { bookId: 'liezi', chapterId: 1, text: '天 地', occurrence: 0 };
test('404, 412, ETag, in-flight edits, offline retry and schema guard', async () => {
  const old = saveMark(a, '甲');
  assert.equal(saveMark({ ...a, text: '天地' }).id, old.id);
  let gets = 0,
    puts = 0;
  globalThis.fetch = async (url, init) => {
    assert.equal(url, cfg.url + 'daoism_highlights.json');
    if (!init.method) {
      if (!gets++) return new Response(null, { status: 404 });
      return Response.json(collection({}), { headers: { ETag: '"v1"' } });
    }
    const h = new Headers(init.headers);
    if (!puts++) {
      assert.equal(h.get('If-None-Match'), '*');
      return new Response(null, { status: 412 });
    }
    assert.equal(h.get('If-Match'), '"v1"');
    saveMark(a, '乙');
    return new Response(null, { status: 204 });
  };
  await syncMarks(cfg);
  assert.equal(puts, 2);
  assert.equal(useMarks.getState().records[old.id].value.note, '乙');
  assert.ok(useMarks.getState().dirty);
  globalThis.fetch = async () => {
    throw Error('offline');
  };
  await syncMarks(cfg);
  assert.match(useMarks.getState().status, /offline/);
  globalThis.fetch = async (_, init) =>
    init.method ? (puts++, new Response()) : Response.json({ schemaVersion: 2, records: {} });
  await syncMarks(cfg);
  assert.equal(puts, 2);
  assert.match(useMarks.getState().status, /升级/);
  globalThis.fetch = async (_, init) => {
    if (!init.method) return Response.json(collection({}));
    puts++;
    assert.equal(new Headers(init.headers).has('If-Match'), false);
    return new Response();
  };
  await syncMarks(cfg);
  assert.equal(puts, 3);
  assert.equal(useMarks.getState().dirty, false);
  saveMark(a, undefined, true);
  importMarks(collection({ [old.id]: old }));
  assert.equal(useMarks.getState().records[old.id].deleted, true);
});
test('v2 download never overwrites new local edits', async () => {
  const { useAppStore } = await import('../src/store/useAppStore');
  const store = useAppStore.getState;
  store().setWebdavConfig(cfg);
  globalThis.fetch = async () => {
    store().setInterpretation('laozi', 1, 'new');
    return Response.json({ type: 'daoism_backup', version: 2, books: {} });
  };
  await store().triggerDownload();
  assert.equal(store().interpretations.laozi[1], 'new');
  assert.ok(store().dirtySince);
});

test('manual backups merge, preserve tombstones and ignore missing collections', async () => {
  const { useAppStore } = await import('../src/store/useAppStore');
  const app = useAppStore.getState();
  const mark = saveMark(a, '丙');
  const backup = app.currentBackup(false);
  const saved = collection();
  app.applyBackupData(backup, true);
  assert.deepEqual(collection(), saved);
  saveMark(a, undefined, true);
  app.applyBackupData({ ...backup, highlights: saved }, true);
  assert.equal(useMarks.getState().records[mark.id].deleted, true);
  assert.throws(() => app.applyBackupData({ highlights: saved }, true));
});

test('empty, download-only and equivalent snapshots never PUT, even when dirty', async () => {
  useMarks.setState({ records: {}, dirty: false });
  let puts = 0;
  let data: unknown = null;
  globalThis.fetch = async (_, init) => {
    if (init.method === 'PUT') puts++;
    return data === null ? new Response(null, { status: 404 }) : Response.json(data);
  };
  await syncMarks(cfg);
  const entry = saveMark(a, '远端');
  data = collection();
  useMarks.setState({ records: {}, dirty: false });
  await syncMarks(cfg);
  assert.deepEqual(useMarks.getState().records[entry.id], entry);
  useMarks.setState({ dirty: true });
  await syncMarks(cfg);
  assert.equal(useMarks.getState().dirty, false);
  assert.equal(puts, 0);
});

test('highlight GET and PUT explain authentication failures', async () => {
  const denied = () => new Response(null, { status: 401 });
  globalThis.fetch = async () => denied();
  await syncMarks(cfg);
  assert.match(useMarks.getState().status, /认证失败，请检查用户名和密码/);
  saveMark(a, '更新');
  globalThis.fetch = async (_, init) => (init.method === 'PUT' ? denied() : Response.json(collection({})));
  await syncMarks(cfg);
  assert.match(useMarks.getState().status, /认证失败，请检查用户名和密码/);
  assert.ok(useMarks.getState().dirty);
});
