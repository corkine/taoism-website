import {useMarks} from '../store/highlights';
import React, { useState, useEffect, useCallback } from 'react';
import { X, Cloud, Upload, Download, CheckCircle, AlertCircle, Loader, Settings, ArrowUpDown } from 'lucide-react';
import {
  WEBDAV_REMOTE_PATH,
  fetchRemoteData,
} from '../utils/webdav';
import { formatTime } from '../utils/time';
import { useAppStore } from '../store/useAppStore';
import { WebDAVConfig, GlobalSyncStatus } from '../types';

type ModalSyncStatus =
  | { type: 'idle' }
  | { type: 'loading'; message: string }
  | { type: 'success'; message: string; time: string }
  | { type: 'error'; message: string };

interface WebDAVSyncModalProps {
  isOpen: boolean;
  onClose: () => void;
  onTriggerSync?: () => Promise<{ needsConfirm: boolean; conflicts?: any[]; mergedData?: any; needsReload?: boolean }>;
  onFinalizeSync?: (mergedData: any) => Promise<void>;
  onExport?: () => void;
  onOpenImport?: () => void;
  globalSyncStatus?: GlobalSyncStatus;
  globalSyncMessage?: string;
  globalLastSyncTime?: string | null;
}

export function WebDAVSyncModal({
  isOpen,
  onClose,
  onTriggerSync,
  onFinalizeSync,
  onExport,
  onOpenImport,
  globalSyncStatus,
  globalSyncMessage,
  globalLastSyncTime,
}: WebDAVSyncModalProps) {
  const storedConfig = useAppStore(s => s.webdavConfig);
  const setStoreConfig = useAppStore(s => s.setWebdavConfig);
  const triggerUpload = useAppStore(s => s.triggerUpload);
  const triggerDownload = useAppStore(s => s.triggerDownload);
  const markStatus = useMarks(s => s.status);
  const marksDirty = useMarks(s => s.dirty);
  const autoSync = useAppStore(s => s.autoSync);
  const setAutoSync = useAppStore(s => s.setAutoSync);

  const [config, setConfig] = useState<WebDAVConfig>(storedConfig ?? { url: '', username: '', password: '' });
  const [status, setStatus] = useState<ModalSyncStatus>({ type: 'idle' });
  const [remoteInfo, setRemoteInfo] = useState<{ syncedAt?: string } | null>(null);
  const [showSettings, setShowSettings] = useState(false);

  const [syncConflicts, setSyncConflicts] = useState<any[] | null>(null);
  const [pendingMergedData, setPendingMergedData] = useState<any>(null);

  // Sync modal local status with global status if global is active
  useEffect(() => {
    if (globalSyncStatus === 'syncing') {
      setStatus({ type: 'loading', message: globalSyncMessage || '正在同步…' });
    } else if (globalSyncStatus === 'success') {
      setStatus({ type: 'success', message: globalSyncMessage || '成功', time: globalLastSyncTime || '' });
    } else if (globalSyncStatus === 'error') {
      setStatus({ type: 'error', message: globalSyncMessage || '失败' });
    }
  }, [globalSyncStatus, globalSyncMessage, globalLastSyncTime]);

  // Unified draft: server config
  const [draftServer, setDraftServer] = useState<WebDAVConfig>({ url: '', username: '', password: '' });

  // Load saved config when modal opens
  useEffect(() => {
    if (isOpen) {
      if (storedConfig) {
        setConfig(storedConfig);
        setDraftServer(storedConfig);
        setShowSettings(false);
      } else {
        setShowSettings(true);
      }
      setStatus({ type: 'idle' });
      setRemoteInfo(null);
    }
  }, [isOpen, storedConfig]);

  const isConfigured = config.url.trim() !== '';

  // Save server config
  const handleSaveAll = () => {
    const trimmed: WebDAVConfig = {
      url: draftServer.url.trim().replace(/\/$/, ''),
      username: draftServer.username.trim(),
      password: draftServer.password,
    };
    setStoreConfig(trimmed);
    setConfig(trimmed);
    setShowSettings(false);
    setStatus({ type: 'idle' });
    setRemoteInfo(null);
  };

  const checkRemote = useCallback(async (cfg: WebDAVConfig) => {
    setStatus({ type: 'loading', message: '正在检查远程文件…' });
    try {
      const data = await fetchRemoteData(cfg);
      if (data) {
        setRemoteInfo({ syncedAt: data.syncedAt });
        setStatus({ type: 'success', message: '远程文件存在', time: data.syncedAt ? formatTime(data.syncedAt) : '' });
      } else {
        setStatus({ type: 'idle' });
        setRemoteInfo(null);
      }
    } catch (e: any) {
      setStatus({ type: 'error', message: e.message || '连接失败' });
    }
  }, []);

  const handleSync = async () => {
    if (onTriggerSync) {
      setSyncConflicts(null);
      setPendingMergedData(null);
      const res = await onTriggerSync();
      if (res.needsConfirm) {
        setSyncConflicts(res.conflicts || []);
        setPendingMergedData(res.mergedData);
      }
      // Successful sync updates the store; UI refreshes without reload.
    }
  };

  const finalizeSync = async () => {
    if (!pendingMergedData || !onFinalizeSync) return;
    try {
      await onFinalizeSync(pendingMergedData);
      setSyncConflicts(null);
      setPendingMergedData(null);
    } catch (e: any) {
      // Error is handled by the hook and set in status
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center p-6">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />

      <div
        className="relative w-full max-w-md shadow-2xl overflow-hidden bg-[#FDFBF7] border-t-4 border-[#A63A2B]"
      >
        {/* ── Modal Header ── */}
        <div className="flex items-center justify-between px-8 pt-8 pb-5">
          <div className="flex items-center gap-3">
            <Cloud size={16} className="text-[#A63A2B]" />
            <h3 className="text-sm font-bold uppercase tracking-[0.25em] text-[#1A1A1A] font-sans">
              WebDAV 同步
            </h3>
          </div>
          <div className="flex items-center gap-3">
            {isConfigured && (
              <button
                onClick={() => {
                  setDraftServer(config);
                  setShowSettings(v => !v);
                }}
                className={`transition-colors ${showSettings ? 'text-[#A63A2B]' : 'text-[#8C8471] hover:text-[#1A1A1A]'}`}
                title="设置"
              >
                <Settings size={16} />
              </button>
            )}
            <button onClick={onClose} className="text-[#8C8471] hover:text-[#1A1A1A] transition-colors">
              <X size={18} />
            </button>
          </div>
        </div>

        {/* ── Settings Panel ── */}
        {showSettings && (
          <div className="px-8 pb-6 space-y-5 border-b border-[#E2DED0]">
            <p className="text-[10px] uppercase tracking-widest text-[#8C8471] font-sans font-bold">
              服务器配置
            </p>
            <div className="space-y-4">
              <div>
                <label className="text-[10px] uppercase tracking-widest text-[#A63A2B] font-sans font-bold block mb-1.5">
                  服务器地址
                </label>
                <input
                  type="text"
                  value={draftServer.url}
                  onChange={e => setDraftServer(prev => ({ ...prev, url: e.target.value }))}
                  placeholder="https://dav.example.com/dav"
                  className="w-full bg-transparent border-b-2 border-[#E2DED0] py-2 focus:border-[#A63A2B] outline-none text-sm font-sans text-[#1A1A1A] placeholder:text-[#8C8471]/50"
                />
              </div>
              <div>
                <label className="text-[10px] uppercase tracking-widest text-[#A63A2B] font-sans font-bold block mb-1.5">
                  用户名
                </label>
                <input
                  type="text"
                  value={draftServer.username}
                  onChange={e => setDraftServer(prev => ({ ...prev, username: e.target.value }))}
                  placeholder="username"
                  className="w-full bg-transparent border-b-2 border-[#E2DED0] py-2 focus:border-[#A63A2B] outline-none text-sm font-sans text-[#1A1A1A] placeholder:text-[#8C8471]/50"
                />
              </div>
              <div>
                <label className="text-[10px] uppercase tracking-widest text-[#A63A2B] font-sans font-bold block mb-1.5">
                  密码
                </label>
                <input
                  type="password"
                  value={draftServer.password}
                  onChange={e => setDraftServer(prev => ({ ...prev, password: e.target.value }))}
                  placeholder="••••••••"
                  className="w-full bg-transparent border-b-2 border-[#E2DED0] py-2 focus:border-[#A63A2B] outline-none text-sm font-sans text-[#1A1A1A] placeholder:text-[#8C8471]/50"
                />
              </div>
            </div>

            <label className="flex items-start gap-3 pt-2 cursor-pointer select-none group">
              <input
                type="checkbox"
                checked={autoSync}
                onChange={e => setAutoSync(e.target.checked)}
                className="mt-0.5 accent-[#A63A2B] w-4 h-4 cursor-pointer"
              />
              <span className="flex-1">
                <span className="block text-[10px] uppercase tracking-widest text-[#1A1A1A] font-sans font-bold">
                  自动双向同步
                </span>
                <span className="block text-[10px] text-[#8C8471] font-sans mt-1 leading-relaxed">
                  应用会适时自动双向同步变更，如果存在冲突，需要您手动确认合并。
                </span>
              </span>
            </label>

            <div className="flex justify-end gap-4 pt-1 font-sans">
              {isConfigured && (
                <button
                  onClick={() => setShowSettings(false)}
                  className="text-[10px] uppercase tracking-widest font-bold text-[#8C8471] hover:text-[#1A1A1A] transition-colors"
                >
                  取消
                </button>
              )}
              <button
                onClick={handleSaveAll}
                className="text-[10px] uppercase tracking-widest font-bold px-6 py-2 bg-[#1A1A1A] text-white hover:bg-[#A63A2B] transition-colors"
              >
                保存
              </button>
            </div>
          </div>
        )}

        {/* ── Sync Actions ── */}
        {isConfigured && !showSettings && (
          <div className="px-8 pb-8 space-y-5">
            <div className="flex items-start gap-2 p-3 bg-[#A63A2B]/5">
              <Cloud size={13} className="text-[#8C8471] mt-0.5 flex-shrink-0" />
              <div className="min-w-0">
                <p className="text-[10px] uppercase tracking-widest text-[#8C8471] font-sans font-bold mb-0.5">
                  同步服务器
                </p>
                <p className="text-xs text-[#1A1A1A] font-sans truncate" title={config.url}>
                  {config.url}
                </p>
                <p className="text-[10px] text-[#8C8471] font-sans mt-1 leading-relaxed break-all">
                  同步文件：
                  <a href={config.url + WEBDAV_REMOTE_PATH} target="_blank" rel="noopener noreferrer" className="hover:text-[#A63A2B] hover:underline">
                    {WEBDAV_REMOTE_PATH}
                  </a>
                  <span className="mx-1 text-[#E2DED0]">·</span>
                  <a href={config.url + '/daoism_highlights.json'} target="_blank" rel="noopener noreferrer" className="hover:text-[#A63A2B] hover:underline">
                    /daoism_highlights.json
                  </a>
                </p>
              </div>
            </div>

            {/* Manual op status */}
            {status.type !== 'idle' && (
              <div className={`flex items-center gap-2 px-3 py-2 bg-[#A63A2B]/5 border-l-2 ${status.type === 'success' ? 'border-[#2D7A5B]' :
                status.type === 'error' ? 'border-[#A63A2B]' : 'border-[#A63A2B]'
                }`}>
                {status.type === 'loading' && <Loader size={12} className="animate-spin text-[#A63A2B] flex-shrink-0" />}
                {status.type === 'success' && <CheckCircle size={12} className="text-[#2D7A5B] flex-shrink-0" />}
                {status.type === 'error' && <AlertCircle size={12} className="text-[#A63A2B] flex-shrink-0" />}
                <div>
                  <p className="text-[10px] font-sans font-bold text-[#8C8471] uppercase tracking-widest">操作状态</p>
                  <p className="text-[11px] font-sans text-[#1A1A1A]">{status.message}</p>
                  {status.type === 'success' && status.time && (
                    <p className="text-[10px] font-sans text-[#8C8471]">{status.time}</p>
                  )}
                  {status.type === 'success' && remoteInfo?.syncedAt && (
                    <p className="text-[10px] font-sans text-[#8C8471]">远程：{formatTime(remoteInfo.syncedAt)}</p>
                  )}
                  {markStatus && (
                    <p role="status" className={`text-[10px] font-sans mt-0.5 ${markStatus.includes('失败') ? 'text-[#A63A2B] font-bold' : 'text-[#8C8471]'}`}>
                      {markStatus}
                    </p>
                  )}
                </div>
              </div>
            )}
            {status.type === 'idle' && (
              markStatus.includes('失败') ? (
                <div role="status" className="flex items-center gap-2 px-3 py-2 bg-[#A63A2B]/5 border-l-2 border-[#A63A2B]">
                  <AlertCircle size={12} className="text-[#A63A2B] flex-shrink-0" />
                  <p className="text-[11px] font-sans text-[#A63A2B] font-bold">{markStatus}</p>
                </div>
              ) : marksDirty ? (
                <div role="status" className="flex items-center gap-2 px-3 py-2 bg-[#F59E0B]/10 border-l-2 border-[#F59E0B]">
                  <p className="text-[11px] font-sans text-[#1A1A1A]">有本地划线修改待同步，点击下方「双向同步」即可合并上传。</p>
                </div>
              ) : (
                <div className="flex items-center gap-2 text-[#8C8471]">
                  <span className="text-xs font-sans">
                    {autoSync ? '已开启自动同步，也可点击下方按钮立即同步。' : '服务器已就绪，点击下方按钮同步数据。'}
                  </span>
                </div>
              )
            )}

            <div>
              <button
                onClick={handleSync}
                disabled={status.type === 'loading'}
                className="w-full flex items-center justify-center gap-2 px-4 py-3 bg-[#A63A2B] text-white text-[11px] uppercase tracking-widest font-bold font-sans hover:bg-[#1A1A1A] transition-colors disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                <ArrowUpDown size={13} />
                双向同步
              </button>

              <div className="mt-3 grid grid-cols-2 gap-3">
                <button
                  onClick={triggerUpload}
                  disabled={status.type === 'loading'}
                  className="flex items-center justify-center gap-2 px-4 py-2.5 border border-[#E2DED0] bg-white text-[#3D3D3D] text-[11px] uppercase tracking-widest font-bold font-sans hover:border-[#1A1A1A] hover:text-[#1A1A1A] transition-colors disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                >
                  <Upload size={12} />
                  强制上传
                </button>
                <button
                  onClick={triggerDownload}
                  disabled={status.type === 'loading'}
                  className="flex items-center justify-center gap-2 px-4 py-2.5 border border-[#E2DED0] bg-white text-[#3D3D3D] text-[11px] uppercase tracking-widest font-bold font-sans hover:border-[#1A1A1A] hover:text-[#1A1A1A] transition-colors disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                >
                  <Download size={12} />
                  强制下载
                </button>
              </div>
            </div>

            <p className="text-[10px] font-sans text-[#8C8471]/70 leading-relaxed">
              双向同步会合并释义、分卷与划线；强制上传/下载仅直接覆盖释义与分卷备份。{' '}
              <button
                onClick={() => checkRemote(config)}
                disabled={status.type === 'loading'}
                className="inline-block text-[10px] uppercase tracking-widest font-sans text-[#8C8471] hover:text-[#A63A2B] underline transition-colors disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                检查远程文件状态
              </button>
            </p>
          </div>
        )}

        {!isConfigured && !showSettings && (
          <div className="px-8 pb-8 text-center">
            <p className="text-sm font-sans text-[#8C8471] mb-4">尚未配置 WebDAV 服务器</p>
            <button
              onClick={() => setShowSettings(true)}
              className="text-[10px] uppercase tracking-widest font-bold px-6 py-2 bg-[#1A1A1A] text-white hover:bg-[#A63A2B] transition-colors"
            >
              立即配置
            </button>
          </div>
        )}

        {/* ── Local Backup Footer (always available, even without WebDAV) ── */}
        {(onExport || onOpenImport) && (
          <div className="px-8 py-4 border-t border-[#E2DED0] bg-[#F7F4EC]/70 flex items-center justify-between font-sans">
            <span className="text-[10px] uppercase tracking-widest text-[#8C8471] font-bold">
              本地备份
            </span>
            <div className="flex items-center gap-3 text-xs font-bold">
              {onExport && (
                <button
                  onClick={onExport}
                  className="text-[#8C8471] hover:text-[#A63A2B] transition-colors cursor-pointer"
                >
                  导出 JSON
                </button>
              )}
              {onExport && onOpenImport && <span className="text-[#E2DED0]">|</span>}
              {onOpenImport && (
                <button
                  onClick={() => {
                    onClose();
                    onOpenImport();
                  }}
                  className="text-[#8C8471] hover:text-[#A63A2B] transition-colors cursor-pointer"
                >
                  导入 / 预设
                </button>
              )}
            </div>
          </div>
        )}

        {/* ── Conflict Confirmation Overlay ── */}
        {syncConflicts && syncConflicts.length > 0 && (
          <div className="absolute inset-0 bg-[#FDFBF7] z-[210] flex flex-col">
            <div className="p-8 pb-4 border-b border-[#E2DED0]">
              <div className="flex items-center gap-2 mb-2">
                <AlertCircle size={16} className="text-[#A63A2B]" />
                <h4 className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#1A1A1A] font-sans">
                  发现合并冲突 ({syncConflicts.length})
                </h4>
              </div>
              <p className="text-xs text-[#8C8471] font-sans">
                以下内容在本地和远端均有修改，程序已尝试自动合并，请确认是否继续。
              </p>
            </div>

            <div className="flex-1 overflow-y-auto p-8 space-y-4">
              {syncConflicts.map((c, i) => (
                <div key={i} className="p-3 bg-[#A63A2B]/5 border border-[#E2DED0] space-y-2">
                  <p className="text-[10px] font-bold uppercase text-[#A63A2B] font-sans">
                    {c.type === 'partition' ? '分卷冲突' : '备注冲突'} - {c.bookId} / {c.key}
                  </p>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <p className="text-[9px] uppercase tracking-tighter text-[#8C8471] font-bold">本地</p>
                      <p className="text-[11px] text-[#1A1A1A] line-clamp-3">{c.local}</p>
                    </div>
                    <div>
                      <p className="text-[9px] uppercase tracking-tighter text-[#8C8471] font-bold">远端</p>
                      <p className="text-[11px] text-[#1A1A1A] line-clamp-3">{c.remote}</p>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div className="p-8 pt-4 border-t border-[#E2DED0] grid grid-cols-2 gap-4">
              <button
                onClick={() => {
                  setSyncConflicts(null);
                  setPendingMergedData(null);
                  setStatus({ type: 'idle' });
                }}
                className="py-3 border-2 border-[#1A1A1A] text-[#1A1A1A] text-[11px] uppercase tracking-widest font-bold font-sans hover:border-[#A63A2B] hover:text-[#A63A2B] transition-colors"
              >
                取消同步
              </button>
              <button
                onClick={finalizeSync}
                className="py-3 bg-[#1A1A1A] text-white text-[11px] uppercase tracking-widest font-bold font-sans hover:bg-[#A63A2B] transition-colors"
              >
                确认并同步
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
