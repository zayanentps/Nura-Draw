import React, { useEffect, useRef } from 'react';
import { ThemeMode } from '../types';
import {
  TextScriptAction,
  TextScriptMode,
  TextSelectionAnchor,
} from '../utils/textScriptFormat';

export interface ActiveTextSelectionInfo {
  selectedText: string;
  fontFamily: string;
  mode: TextScriptMode;
  hasOverrides: boolean;
  anchor: TextSelectionAnchor;
  start: number;
  end: number;
}

interface TextOpenTypePopupProps {
  info: ActiveTextSelectionInfo | null;
  isOpen: boolean;
  onToggleOpen: () => void;
  onClose: () => void;
  onApplyAction: (action: TextScriptAction) => void;
  theme: ThemeMode;
}

interface FeatureTile {
  action: TextScriptAction;
  label: string;
  previewStyle: 'normal' | 'numerator' | 'denominator';
}

export const TextOpenTypePopup: React.FC<TextOpenTypePopupProps> = ({
  info,
  isOpen,
  onToggleOpen,
  onClose,
  onApplyAction,
  theme,
}) => {
  const isDark = theme === 'dark';
  const popupRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (popupRef.current && !popupRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('mousedown', handleOutside, true);
    window.addEventListener('keydown', handleEsc, true);
    return () => {
      window.removeEventListener('mousedown', handleOutside, true);
      window.removeEventListener('keydown', handleEsc, true);
    };
  }, [isOpen, onClose]);

  if (!info) return null;

  const sampleText = info.selectedText.trim().slice(0, 4) || info.selectedText.slice(0, 4) || '2';

  // Exact CorelDRAW-style contextual tiles based on current selection formatting
  let tiles: FeatureTile[] = [];
  if (info.mode === 'numerator') {
    tiles = [
      { action: 'original', label: 'Original', previewStyle: 'numerator' },
      { action: 'denominator', label: 'Denominator', previewStyle: 'denominator' },
      { action: 'remove_numerator', label: 'Remove Numerator', previewStyle: 'normal' },
      { action: 'remove_all', label: 'Remove all', previewStyle: 'normal' },
    ];
  } else if (info.mode === 'denominator') {
    tiles = [
      { action: 'original', label: 'Original', previewStyle: 'denominator' },
      { action: 'numerator', label: 'Numerator', previewStyle: 'numerator' },
      { action: 'remove_denominator', label: 'Remove Denominator', previewStyle: 'normal' },
      { action: 'remove_all', label: 'Remove all', previewStyle: 'normal' },
    ];
  } else {
    tiles = [
      { action: 'original', label: 'Original', previewStyle: 'normal' },
      { action: 'numerator', label: 'Numerator', previewStyle: 'numerator' },
      { action: 'denominator', label: 'Denominator', previewStyle: 'denominator' },
      ...(info.hasOverrides
        ? [{ action: 'remove_all' as TextScriptAction, label: 'Remove all', previewStyle: 'normal' as const }]
        : []),
    ];
  }

  // Clamp popup horizontal position inside viewport
  const popupWidth = 360;
  const clampedX = Math.max(8, Math.min(window.innerWidth - popupWidth - 8, info.anchor.x - 10));
  const clampedY = Math.max(8, Math.min(window.innerHeight - 190, info.anchor.y + 8));

  const renderPreviewGlyph = (style: 'normal' | 'numerator' | 'denominator') => {
    const baseCls = 'inline-block leading-none select-none';
    const fontStyle = { fontFamily: info.fontFamily || 'Arial, sans-serif' };
    if (style === 'numerator') {
      return (
        <span className={`${baseCls} text-[19px] font-semibold -translate-y-2`} style={fontStyle}>
          {sampleText}
        </span>
      );
    }
    if (style === 'denominator') {
      return (
        <span className={`${baseCls} text-[19px] font-semibold translate-y-2`} style={fontStyle}>
          {sampleText}
        </span>
      );
    }
    return (
      <span className={`${baseCls} text-[30px] font-normal`} style={fontStyle}>
        {sampleText}
      </span>
    );
  };

  return (
    <div ref={popupRef} className="fixed inset-0 pointer-events-none z-[75] print:hidden">
      {/* Small CorelDRAW-style blue interactive triangle indicator attached beneath the selected text */}
      <button
        type="button"
        onMouseDown={(e) => {
          // Crucial: prevent Fabric IText from losing focus / exiting edit mode!
          e.preventDefault();
          e.stopPropagation();
          onToggleOpen();
        }}
        title="Text Formatting Options (Numerator / Denominator / Remove)"
        style={{
          left: `${info.anchor.x}px`,
          top: `${info.anchor.y - 1}px`,
          transform: 'translateX(-50%)',
        }}
        className="pointer-events-auto fixed flex items-center justify-center w-5 h-3 cursor-pointer group focus:outline-none"
      >
        <span className="flex items-center justify-center w-4 h-2.5 rounded-b-[4px] bg-[#bfe4fa] border border-[#6cb8e6] shadow-xs group-hover:bg-[#00a2ed] group-hover:border-[#0078d7] transition">
          <svg
            viewBox="0 0 8 5"
            className="w-2 h-1.5 fill-black group-hover:fill-white transition"
            aria-hidden="true"
          >
            <path d="M0 0L4 5L8 0H0Z" />
          </svg>
        </span>
      </button>

      {/* Interactive Feature Preview Popup (matching reference screenshot) */}
      {isOpen && (
        <div
          onMouseDown={(e) => {
            e.preventDefault();
            e.stopPropagation();
          }}
          style={{
            left: `${clampedX}px`,
            top: `${clampedY}px`,
            width: `${popupWidth}px`,
            fontFamily: 'Segoe UI, Tahoma, sans-serif',
          }}
          className={`pointer-events-auto fixed border shadow-xl rounded-[2px] p-1.5 grid grid-cols-3 gap-1 ${
            isDark
              ? 'bg-[#3d4046] border-[#6a6e77] text-zinc-100'
              : 'bg-white border-[#b5b8bd] text-zinc-900'
          }`}
        >
          {tiles.map((tile) => (
            <button
              key={tile.action}
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onApplyAction(tile.action);
              }}
              className={`flex flex-col items-start justify-between text-left px-2 pt-1 pb-2 h-[78px] rounded-[2px] border border-transparent cursor-pointer transition ${
                isDark
                  ? 'hover:bg-[#4f535b] hover:border-sky-400/60'
                  : 'hover:bg-[#e8f4fc] hover:border-[#7da2ce]'
              }`}
            >
              <span
                className={`text-[11px] leading-tight whitespace-nowrap ${
                  isDark ? 'text-zinc-300' : 'text-zinc-500'
                }`}
              >
                {tile.label}
              </span>
              <div className="w-full flex-1 flex items-center justify-start pt-0.5 pl-0.5 overflow-hidden">
                {renderPreviewGlyph(tile.previewStyle)}
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
