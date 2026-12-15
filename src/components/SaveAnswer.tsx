import { useState } from 'react';
import { createPortal } from 'react-dom';
import { Highlighter, X } from 'lucide-react';
import { saveMark, findMark } from '../store/highlights';
import type { Anchor } from '../utils/record_merge';

export function SaveAnswer({ anchor, text }: { anchor: Anchor; text: string }) {
  const [saved, setSaved] = useState(false);
  const [choose, setChoose] = useState(false);

  function save(append?: boolean) {
    const old = findMark(anchor)?.value?.note;
    if (old && append === undefined) return setChoose(true);
    const plain = text
      .replace(/^#{1,6}\s+/gm, '')
      .replace(/\*\*([^*]+)\*\*/g, '$1')
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
      .trim();
    if (!plain) return;
    saveMark(anchor, append && old ? old + '\n\n' + plain : plain);
    setSaved(true);
    setChoose(false);
  }

  return (
    <div className="mt-2 pt-1.5 border-t border-[#E2DED0]/60 text-[11px] font-sans font-bold text-[#A63A2B]">
      <button
        onClick={() => save()}
        className="hover:underline cursor-pointer"
      >
        {saved ? '已存为注释' : '存为注释'}
      </button>
      {choose &&
        createPortal(
          <div className="fixed inset-0 z-[260] flex items-center justify-center p-6">
            <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setChoose(false)} />
            <div
              role="dialog"
              aria-modal="true"
              className="relative w-full max-w-sm bg-[#FDFBF7] border-t-4 border-[#A63A2B] shadow-2xl overflow-hidden font-sans"
            >
              <div className="flex items-center justify-between px-7 pt-7 pb-4 border-b border-[#E2DED0]">
                <div className="flex items-center gap-2.5">
                  <Highlighter size={15} className="text-[#A63A2B]" />
                  <h3 className="text-sm font-bold uppercase tracking-[0.2em] text-[#1A1A1A]">
                    保存为注释
                  </h3>
                </div>
                <button
                  onClick={() => setChoose(false)}
                  className="text-[#8C8471] hover:text-[#1A1A1A] transition-colors cursor-pointer"
                >
                  <X size={18} />
                </button>
              </div>
              <div className="px-7 py-5">
                <p className="text-xs text-[#3D3D3D] leading-relaxed">
                  该划线已有注释，请选择将 AI 回答追加到末尾，或替换原有注释。
                </p>
              </div>
              <div className="px-7 py-4 border-t border-[#E2DED0] bg-[#F7F4EC]/70 flex items-center justify-end gap-2.5">
                <button
                  onClick={() => setChoose(false)}
                  className="px-2.5 py-2 text-[11px] font-bold text-[#8C8471] hover:text-[#1A1A1A] transition-colors cursor-pointer"
                >
                  取消
                </button>
                <button
                  onClick={() => save(false)}
                  className="px-3.5 py-2 border border-[#E2DED0] bg-white text-[#1A1A1A] text-[11px] uppercase tracking-widest font-bold hover:border-[#A63A2B] hover:text-[#A63A2B] transition-colors cursor-pointer"
                >
                  替换原有
                </button>
                <button
                  onClick={() => save(true)}
                  className="px-3.5 py-2 bg-[#1A1A1A] text-white text-[11px] uppercase tracking-widest font-bold hover:bg-[#A63A2B] transition-colors cursor-pointer"
                >
                  追加到末尾
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
