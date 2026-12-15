import { WebDAVConfig } from '../types';
import type { BackupData } from '../types';

export const WEBDAV_REMOTE_PATH = '/daoism_backup.json';

export async function fetchRemoteData(cfg: WebDAVConfig): Promise<BackupData | null> {
  const res = await fetch(cfg.url + WEBDAV_REMOTE_PATH, {
    method: 'GET',
    headers: {
      Authorization: getAuthHeader(cfg.username, cfg.password),
      'Cache-Control': 'no-cache, no-store, must-revalidate',
      Pragma: 'no-cache',
    },
  });
  if (res.status === 404) return null;
  if (res.status === 401) throw new Error('认证失败，请检查用户名和密码');
  if (!res.ok) throw new Error(`服务器返回 ${res.status}`);
  return res.json();
}

/**
 * Upload a backup object to WebDAV.  Caller must supply the data; the store
 * builds it via `buildBackupData(pickNormalized(state), includeAI)`.
 */
export async function pushBackupToRemote(cfg: WebDAVConfig, data: BackupData): Promise<string> {
  const body = JSON.stringify(data, null, 2);
  const res = await fetch(cfg.url + WEBDAV_REMOTE_PATH, {
    method: 'PUT',
    headers: {
      Authorization: getAuthHeader(cfg.username, cfg.password),
      'Content-Type': 'application/json',
    },
    body,
  });
  if (res.status === 401) throw new Error('认证失败，请检查用户名和密码');
  if (!res.ok && res.status !== 201 && res.status !== 204)
    throw new Error(`上传失败：服务器返回 ${res.status}`);
  return data.syncedAt;
}

function getAuthHeader(username: string, password: string) {
  return 'Basic ' + btoa(`${username}:${password}`);
}

export async function getJson(cfg: WebDAVConfig, path: string) {
  const res = await fetch(cfg.url.replace(/\/+$/, '') + path, {
    headers: { Authorization: getAuthHeader(cfg.username, cfg.password) },
    cache: 'no-store',
    signal: AbortSignal.timeout(30000),
  });
  if (res.status === 404) return null;
  if (res.status === 401) throw new Error('认证失败，请检查用户名和密码');
  if (res.status !== 200) throw Error('读取失败 ' + res.status);
  return { data: await res.json(), etag: res.headers.get('ETag') };
}
export async function putJson(
  cfg: WebDAVConfig,
  path: string,
  data: unknown,
  conditions: Record<string, string>,
) {
  const res = await fetch(cfg.url.replace(/\/+$/, '') + path, {
    method: 'PUT',
    headers: {
      Authorization: getAuthHeader(cfg.username, cfg.password),
      'Content-Type': 'application/json',
      ...conditions,
    },
    body: JSON.stringify(data),
    signal: AbortSignal.timeout(30000),
  });
  if (res.status === 401) throw new Error('认证失败，请检查用户名和密码');
  return res.status;
}
