import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLocation, useNavigate } from 'react-router-dom';
import { Bot, Edit2, Highlighter, Trash2, X } from 'lucide-react';
import { BOOKS } from '../data/book';
import { useMarks, saveMark, findMark } from '../store/highlights';
import { indexText, norm, type Anchor, type Entry } from '../utils/record_merge';
import { useAIUIStore } from '../store/useAIUIStore';

function Panel({
  title,
  icon,
  headerExtra,
  close,
  drawer,
  zIndex = 200,
  children,
}: {
  title: string;
  icon?: React.ReactNode;
  headerExtra?: React.ReactNode;
  close: () => void;
  drawer?: boolean;
  zIndex?: number;
  children: React.ReactNode;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        close();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [close]);

  return createPortal(
    <div
      className={`fixed inset-0 ${drawer ? 'flex justify-end' : 'flex items-center justify-center p-6'}`}
      style={{ zIndex }}
      onKeyDown={(e) => e.stopPropagation()}
    >
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={close} />
      <div
        role="dialog"
        aria-modal="true"
        className={
          'relative flex flex-col bg-[#FDFBF7] border-t-4 border-[#A63A2B] shadow-2xl overflow-hidden ' +
          (drawer
            ? 'w-full max-w-sm h-full border-l border-l-[#E2DED0]'
            : 'w-full max-w-md max-h-[82vh]')
        }
      >
        <div
          className={
            'flex items-center justify-between gap-2 border-b border-[#E2DED0] flex-shrink-0 ' +
            (drawer ? 'px-4 py-3' : 'px-7 pt-7 pb-4')
          }
        >
          <div className="flex items-center gap-2 min-w-0">
            {icon ?? <Highlighter size={drawer ? 14 : 15} className="text-[#A63A2B] flex-shrink-0" />}
            <h3 className="text-sm font-bold uppercase tracking-[0.2em] text-[#1A1A1A] font-sans whitespace-nowrap">
              {title}
            </h3>
            {headerExtra}
          </div>
          <button
            onClick={close}
            title="关闭"
            className="text-[#8C8471] hover:text-[#1A1A1A] transition-colors cursor-pointer flex-shrink-0"
          >
            <X size={drawer ? 16 : 18} />
          </button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  );
}

function ask(a: Anchor, id?: string) {
  const { text, occurrence, bookId, chapterId } = a;
  useAIUIStore.setState({
    mode: { kind: 'selection', text, occurrence, bookId, chapterId, highlightId: id },
    isVisible: true,
    isOpen: true,
    initialMessage: null,
  });
}

function Details({
  entries,
  edit,
  close,
  onAsk,
  zIndex = 210,
}: {
  entries: Entry[];
  edit: boolean;
  close: () => void;
  onAsk?: () => void;
  zIndex?: number;
}) {
  const [idx, setIdx] = useState(0);
  const [editing, setEditing] = useState(edit);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [staleDraft, setStaleDraft] = useState<string | null>(null);
  const e = entries[idx];
  const v = e.value!;
  const book = BOOKS.find((b) => b.id === v.bookId);
  const hasChapter = book?.content.some((c) => c.id === v.chapterId);

  function switchEntry(nextIdx: number) {
    setIdx(nextIdx);
    setConfirmDelete(false);
    setStaleDraft(null);
  }

  function handleSaveNote(draft: string, force = false) {
    if (!force && findMark(v) !== e) {
      setStaleDraft(draft);
      return;
    }
    saveMark(v, draft);
    close();
  }

  function handleDelete(force = false) {
    if (!force && findMark(v)?.value?.note) {
      setConfirmDelete(true);
      return;
    }
    saveMark(v, undefined, true);
    close();
  }

  return (
    <Panel
      title={`${editing ? '编辑注释' : '划线详情'}${book ? ` · ${book.title}` : ''}`}
      close={close}
      zIndex={zIndex}
    >
      <div className="flex-1 overflow-y-auto px-7 py-5 space-y-5">
        {!editing && entries.length > 1 && (
          <div className="flex flex-wrap gap-2 font-sans">
            {entries.map((r, i) => (
              <button
                key={r.id}
                onClick={() => switchEntry(i)}
                className={`px-2.5 py-1 text-[11px] font-bold tracking-wider transition-colors cursor-pointer ${
                  idx === i
                    ? 'bg-[#A63A2B] text-white'
                    : 'border border-[#E2DED0] text-[#8C8471] hover:border-[#A63A2B] hover:text-[#A63A2B]'
                }`}
              >
                划线 {i + 1}
              </button>
            ))}
          </div>
        )}

        <blockquote className="border-l-2 border-[#A63A2B] bg-[#F7F4EC]/70 pl-3.5 pr-3 py-2.5 max-h-40 overflow-y-auto text-[15px] leading-relaxed font-serif text-[#2D2926] whitespace-pre-wrap">
          {v.text}
        </blockquote>

        {editing ? (
          <form
            className="space-y-4"
            onSubmit={(ev) => {
              ev.preventDefault();
              handleSaveNote(String(new FormData(ev.currentTarget).get('note')));
            }}
          >
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-[0.2em] text-[#8C8471] font-sans mb-2">
                注释内容
              </label>
              <textarea
                name="note"
                autoFocus
                rows={5}
                placeholder="记录读音、通假字、训诂或个人理解…"
                defaultValue={v.note ?? ''}
                onChange={() => staleDraft !== null && setStaleDraft(null)}
                className="w-full p-4 bg-white border border-[#E2DED0] focus:border-[#A63A2B] outline-none text-sm font-serif leading-relaxed text-[#2D2926] placeholder:text-[#8C8471]/60 transition-colors resize-y"
              />
            </div>

            {staleDraft !== null && (
              <div className="p-3 bg-[#A63A2B]/5 border-l-2 border-[#A63A2B] flex items-center justify-between gap-3 font-sans">
                <span className="text-xs text-[#1A1A1A]">该划线已在后台更新，仍要保存当前编辑？</span>
                <button
                  type="button"
                  onClick={() => handleSaveNote(staleDraft, true)}
                  className="px-3 py-1 bg-[#A63A2B] text-white text-[11px] font-bold tracking-wider hover:bg-[#1A1A1A] transition-colors flex-shrink-0 cursor-pointer"
                >
                  仍保存
                </button>
              </div>
            )}

            <div className="flex justify-end items-center gap-4 pt-1 font-sans">
              <button
                type="button"
                onClick={close}
                className="text-[11px] uppercase tracking-widest font-bold text-[#8C8471] hover:text-[#1A1A1A] transition-colors cursor-pointer"
              >
                取消
              </button>
              <button
                type="submit"
                className="px-5 py-2 bg-[#1A1A1A] text-white text-[11px] uppercase tracking-widest font-bold hover:bg-[#A63A2B] transition-colors cursor-pointer"
              >
                保存注释
              </button>
            </div>
          </form>
        ) : (
          <div className="space-y-4">
            <div>
              <div className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#8C8471] font-sans mb-2">
                注释
              </div>
              {v.note ? (
                <p className="text-sm leading-loose font-serif text-[#3D3D3D] whitespace-pre-wrap break-words">
                  {v.note}
                </p>
              ) : (
                <p className="text-xs font-sans text-[#8C8471]/70">暂无注释</p>
              )}
            </div>

            {confirmDelete && (
              <div className="p-3.5 bg-[#A63A2B]/5 border-l-2 border-[#A63A2B] space-y-3 font-sans">
                <p className="text-xs text-[#1A1A1A]">取消划线将同时删除这条注释，确认继续？</p>
                <div className="flex justify-end gap-3">
                  <button
                    onClick={() => setConfirmDelete(false)}
                    className="text-[11px] font-bold text-[#8C8471] hover:text-[#1A1A1A] transition-colors cursor-pointer"
                  >
                    取消
                  </button>
                  <button
                    onClick={() => handleDelete(true)}
                    className="px-3.5 py-1.5 bg-[#A63A2B] text-white text-[11px] font-bold tracking-wider hover:bg-[#1A1A1A] transition-colors cursor-pointer"
                  >
                    确认删除
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {!editing && (
        <div className="px-7 py-4 border-t border-[#E2DED0] bg-[#F7F4EC]/70 flex items-center justify-between gap-2 font-sans flex-shrink-0">
          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                setConfirmDelete(false);
                setEditing(true);
              }}
              className="flex items-center gap-1.5 px-3.5 py-2 bg-[#1A1A1A] text-white text-[11px] uppercase tracking-widest font-bold hover:bg-[#A63A2B] transition-colors cursor-pointer"
            >
              <Edit2 size={11} />
              {v.note ? '编辑注释' : '添加注释'}
            </button>
            {hasChapter && (
              <button
                onClick={() => {
                  close();
                  onAsk?.();
                  ask(v, e.id);
                }}
                className="flex items-center gap-1.5 px-3.5 py-2 border border-[#E2DED0] bg-white text-[#1A1A1A] text-[11px] uppercase tracking-widest font-bold hover:border-[#A63A2B] hover:text-[#A63A2B] transition-colors cursor-pointer"
              >
                <Bot size={12} />
                问 AI
              </button>
            )}
          </div>
          <button
            onClick={() => handleDelete()}
            className="flex items-center gap-1 px-2 py-2 text-[11px] font-bold text-[#8C8471] hover:text-[#A63A2B] transition-colors cursor-pointer"
          >
            <Trash2 size={12} />
            取消划线
          </button>
        </div>
      )}
    </Panel>
  );
}

export function Summary({ bookId, className }: { bookId: string; className?: string }) {
  const [open, setOpen] = useState(false);
  const [all, setAll] = useState(false);
  const [notes, setNotes] = useState(false);
  const [detail, setDetail] = useState<Entry>();
  const records = useMarks((s) => s.records);
  const status = useMarks((s) => s.status);
  const navigate = useNavigate();

  const rows = useMemo(() => {
    if (!open) return [];
    const indexes = new Map<string, ReturnType<typeof indexText>>();
    return Object.values(records)
      .filter(({ value: v }) => v && (all || v.bookId === bookId) && (!notes || v.note))
      .map((e) => {
        const v = e.value!;
        const b = BOOKS.find((b) => b.id === v.bookId);
        const c = b?.content.find((c) => c.id === v.chapterId);
        const key = v.bookId + '/' + v.chapterId;
        if (c && !indexes.has(key)) indexes.set(key, indexText(c.content));
        return { e, v, b, c, key, pos: indexes.get(key)?.locate(v)?.start ?? Infinity };
      })
      .sort(
        (a, b) =>
          (a.b ? BOOKS.indexOf(a.b) : 999) - (b.b ? BOOKS.indexOf(b.b) : 999) ||
          a.v.chapterId - b.v.chapterId ||
          a.pos - b.pos,
      );
  }, [open, all, notes, bookId, records]);

  return (
    <>
      <button
        className={className ?? 'px-2 text-sm text-[#a63a2b] whitespace-nowrap'}
        onClick={() => setOpen(true)}
      >
        划线
      </button>
      {open && (
        <Panel
          drawer
          title="划线与注释"
          headerExtra={
            status.includes('失败') ? (
              <span className="text-[10px] font-sans font-bold text-[#A63A2B] truncate" title={status}>
                {status}
              </span>
            ) : undefined
          }
          close={() => setOpen(false)}
        >
          <div className="px-4 py-2 border-b border-[#E2DED0] bg-[#F7F4EC]/70 flex items-center justify-between gap-2 flex-shrink-0 font-sans">
            <div className="flex items-center gap-3.5 text-xs text-[#3D3D3D]">
              <label className="flex items-center gap-1.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={all}
                  onChange={() => setAll(!all)}
                  className="accent-[#A63A2B] w-3.5 h-3.5 cursor-pointer"
                />
                <span>全部典籍</span>
              </label>
              <label className="flex items-center gap-1.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={notes}
                  onChange={() => setNotes(!notes)}
                  className="accent-[#A63A2B] w-3.5 h-3.5 cursor-pointer"
                />
                <span>仅看有注释</span>
              </label>
            </div>
            <span className="text-[10px] font-bold tracking-widest text-[#8C8471]">
              {rows.length} 条
            </span>
          </div>

          <div className="flex-1 overflow-y-auto px-3 py-2.5 space-y-2">
            {!rows.length && (
              <div className="py-14 text-center space-y-2">
                <Highlighter size={22} className="mx-auto text-[#E2DED0]" />
                <p className="text-xs font-sans text-[#8C8471]">选中原文即可划线或添加注释</p>
              </div>
            )}

            {rows.map(({ e, v, b, c, key, pos }) => (
              <article
                key={e.id}
                className="px-3 py-2.5 bg-white border border-[#E2DED0] hover:border-[#A63A2B]/50 transition-colors"
              >
                <div className="flex items-center justify-between gap-2">
                  <button
                    className="text-left min-w-0 flex-1 text-[10px] font-bold tracking-wider text-[#A63A2B] font-sans truncate cursor-pointer"
                    onClick={() => {
                      if (!isFinite(pos)) return setDetail(e);
                      setOpen(false);
                      navigate('/' + key, { state: { mark: e.id } });
                    }}
                  >
                    {b?.title ?? v.bookId} · {c?.title ?? `第 ${v.chapterId} 章`}
                    {!isFinite(pos) && <span className="text-[#8C8471]"> · 原文未匹配</span>}
                  </button>
                  <button
                    className="text-[11px] font-sans text-[#8C8471] hover:text-[#A63A2B] transition-colors flex-shrink-0 cursor-pointer"
                    onClick={() => setDetail(e)}
                  >
                    编辑
                  </button>
                </div>
                <button
                  className="text-left w-full cursor-pointer"
                  onClick={() => {
                    if (!isFinite(pos)) return setDetail(e);
                    setOpen(false);
                    navigate('/' + key, { state: { mark: e.id } });
                  }}
                >
                  <p className="mt-1 text-[13px] leading-relaxed font-serif text-[#2D2926] line-clamp-2">
                    {v.text}
                  </p>
                  {v.note && (
                    <p className="mt-1.5 pl-2 border-l-2 border-[#E2DED0] text-xs leading-snug font-serif text-[#8C8471] line-clamp-2">
                      {v.note}
                    </p>
                  )}
                </button>
              </article>
            ))}
          </div>
        </Panel>
      )}
      {detail && (
        <Details
          entries={[detail]}
          onAsk={() => setOpen(false)}
          edit={false}
          close={() => setDetail(undefined)}
        />
      )}
    </>
  );
}

const TOOLBAR_ITEMS = ['划线', '注释', '问 AI', '复制'] as const;

export function HighlightText({
  bookId,
  chapterId,
  raw,
}: {
  key?: string;
  bookId: string;
  chapterId: number;
  raw: string;
}) {
  const root = useRef<HTMLDivElement>(null);
  const location = useLocation();
  const records = useMarks((s) => s.records);
  const [menu, setMenu] = useState<{ a: Anchor; x: number; y: number }>();
  const [details, setDetails] = useState<{ entries: Entry[]; edit: boolean }>();
  const index = useMemo(() => indexText(raw), [raw]);
  const ranges = useMemo(
    () =>
      Object.values(records)
        .flatMap((e) => {
          const v = e.value;
          if (!v || v.bookId !== bookId || v.chapterId !== chapterId) return [];
          const r = index.locate(v);
          return r ? [{ ...r, e }] : [];
        })
        .sort((a, b) => a.end - a.start - (b.end - b.start)),
    [records, index, bookId, chapterId],
  );

  useEffect(() => {
    let dragging = false;
    function update() {
      if (dragging) return;
      const s = window.getSelection();
      const el = root.current;
      if (!el || !s?.rangeCount || s.isCollapsed || !el.contains(s.anchorNode) || !el.contains(s.focusNode))
        return setMenu(undefined);
      const range = s.getRangeAt(0);
      const prefix = range.cloneRange();
      prefix.selectNodeContents(el);
      prefix.setEnd(range.startContainer, range.startOffset);
      const start = norm(prefix.toString()).length;
      const target = norm(range.toString());
      if (!target) return setMenu(undefined);
      const a = index.selectNormalized(start, target);
      if (!a) return setMenu(undefined);
      const anchor = { bookId, chapterId, ...a };
      const box = range.getBoundingClientRect();
      setMenu({
        a: anchor,
        x: Math.max(96, Math.min(innerWidth - 96, box.left + box.width / 2)),
        y:
          box.top > 42
            ? Math.min(innerHeight - 38, box.top - 34)
            : Math.max(6, Math.min(innerHeight - 38, box.bottom + 6)),
      });
    }
    function onMouseDown(e: MouseEvent) {
      if (e.button === 0 && root.current?.contains(e.target as Node)) {
        dragging = true;
        setMenu(undefined);
      }
    }
    function onMouseUp() {
      if (!dragging) return;
      dragging = false;
      requestAnimationFrame(update);
    }
    document.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mouseup', onMouseUp);
    document.addEventListener('selectionchange', update);
    window.addEventListener('scroll', update);
    return () => {
      document.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mouseup', onMouseUp);
      document.removeEventListener('selectionchange', update);
      window.removeEventListener('scroll', update);
    };
  }, [raw, index, bookId, chapterId]);

  useEffect(() => {
    const id = location.state?.mark;
    if (!id || !root.current) return;
    const els = [...root.current.querySelectorAll<HTMLElement>('[data-mark]')].filter((el) =>
      el.dataset.mark?.split(' ').includes(id),
    );
    els[0]?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    els.forEach((el) => el.animate([{ background: '#EED091' }, { background: 'transparent' }], 2200));
  }, [location.key]);

  function render(text: string, offset: number) {
    const end = offset + text.length;
    const cuts = [
      ...new Set([
        offset,
        end,
        ...ranges.flatMap((r) => [r.start, r.end]).filter((n) => n > offset && n < end),
      ]),
    ].sort((a, b) => a - b);
    return cuts.slice(0, -1).map((start, i) => {
      const hits = ranges.filter((r) => r.start <= start && start < r.end).map((r) => r.e);
      const chunk = raw.slice(start, cuts[i + 1]);
      if (!hits.length) return chunk;
      const note = hits.some((e) => e.value?.note);
      return (
        <span
          key={start}
          data-mark={hits.map((e) => e.id).join(' ')}
          style={{
            cursor: 'pointer',
            textDecorationLine: 'underline',
            textDecorationColor: '#B35442',
            textUnderlineOffset: '0.23em',
            textDecorationThickness: '1px',
            textDecorationStyle: note ? 'dashed' : 'solid',
            backgroundColor: note ? '#b3544210' : undefined,
          }}
          onClick={() => {
            if (window.getSelection()?.isCollapsed) setDetails({ entries: hits, edit: false });
          }}
        >
          {chunk}
        </span>
      );
    });
  }

  function run(kind: string) {
    if (!menu) return;
    const a = menu.a;
    window.getSelection()?.removeAllRanges();
    setMenu(undefined);
    if (kind === '复制') {
      navigator.clipboard?.writeText(a.text).catch(() => window.prompt('复制原文', a.text)) ??
        window.prompt('复制原文', a.text);
      return;
    }
    if (kind === '问 AI') return ask(a);
    const old = findMark(a);
    const e = old ?? saveMark(a);
    if (old || kind === '注释') setDetails({ entries: [e], edit: kind === '注释' });
  }

  return (
    <>
      <div
        ref={root}
        className="text-xl md:text-2xl leading-loose text-[#2D2926] text-justify tracking-wide whitespace-pre-wrap"
      >
        {bookId === 'laozi' ? (
          <p
            className={
              ranges.some((r) => r.start === 0)
                ? ''
                : 'first-letter:text-[#A63A2B] first-letter:font-bold first-letter:text-5xl md:first-letter:text-6xl first-letter:float-left first-letter:mr-3 md:first-letter:mr-4 first-letter:mt-1 md:first-letter:mt-2'
            }
          >
            {render(raw, 0)}
          </p>
        ) : (
          [...raw.matchAll(/\S[^]*?(?=\n\s*\n|$)/g)].map((m, i) => (
            <p
              key={m.index}
              className={
                'indent-[2em] ' +
                (i
                  ? 'mt-[1em]'
                  : ranges.some((r) => r.start === m.index)
                    ? ''
                    : 'first-letter:text-[#A63A2B] first-letter:font-bold')
              }
            >
              {render(m[0].trimEnd(), m.index!)}
            </p>
          ))
        )}
      </div>
      {menu &&
        createPortal(
          <div
            role="toolbar"
            className="fixed z-[500] flex items-center divide-x divide-[#E2DED0] rounded-sm border border-[#E2DED0] bg-[#FDFBF7]/95 text-[#2D2926] shadow-md select-none -translate-x-1/2 font-sans"
            style={{ top: menu.y, left: menu.x }}
            onMouseDown={(e) => e.preventDefault()}
          >
            {TOOLBAR_ITEMS.map((key) => (
              <button
                key={key}
                onClick={() => run(key)}
                className="px-2.5 py-1 text-[11px] font-medium tracking-wider hover:text-[#A63A2B] hover:bg-[#A63A2B]/5 transition-colors whitespace-nowrap cursor-pointer"
              >
                {key}
              </button>
            ))}
          </div>,
          document.body,
        )}
      {details && <Details {...details} close={() => setDetails(undefined)} />}
    </>
  );
}
