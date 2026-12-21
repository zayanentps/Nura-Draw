import React, { useEffect, useRef, useState } from 'react';
import * as fabric from 'fabric';
import { X } from 'lucide-react';
import {
  PrintMergeDataset,
  PrintMergeFieldType,
  getActiveMergeRecords,
} from '../utils/printMergeEngine';
import { ThemeMode } from '../types';

interface PrintMergeToolbarProps {
  dataset: PrintMergeDataset | null;
  visible: boolean;
  selectedObject: fabric.FabricObject | null;
  placedFieldsCount: number;
  onCreateDataSource: () => void;
  onEditDataSource: () => void;
  onInsertField: (fieldName: string, fieldType: PrintMergeFieldType) => void;
  onUpdateField: (fieldName: string, fieldType: PrintMergeFieldType) => void;
  onMergeToNewDocument: () => void;
  onPerformPrintMerge: () => void;
  onCloseToolbar: () => void;
  isMerging?: boolean;
  theme?: ThemeMode;
}

const EMPTY_FIELDS: string[] = [];

export const PrintMergeToolbar: React.FC<PrintMergeToolbarProps> = ({
  dataset,
  visible,
  selectedObject,
  placedFieldsCount,
  onCreateDataSource,
  onEditDataSource,
  onInsertField,
  onUpdateField,
  onMergeToNewDocument,
  onPerformPrintMerge,
  onCloseToolbar,
  isMerging = false,
  theme = 'light',
}) => {
  const isDark = theme === 'dark';
  const [selectedField, setSelectedField] = useState<string>('');
  const [fieldType, setFieldType] = useState<PrintMergeFieldType>('text');

  // Draggable floating window position (top-right area so design stays unobstructed)
  const [pos, setPos] = useState<{ x: number; y: number }>(() => {
    if (typeof window !== 'undefined') {
      return { x: Math.max(24, window.innerWidth - 360), y: 145 };
    }
    return { x: 640, y: 145 };
  });
  const dragRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(null);

  const fields = dataset?.fields || EMPTY_FIELDS;
  const hasDataset = Boolean(dataset && fields.length > 0);
  const activeRecordsCount = dataset ? getActiveMergeRecords(dataset).length : 0;

  useEffect(() => {
    if (fields.length > 0 && !fields.includes(selectedField)) {
      setSelectedField(fields[0]);
    } else if (fields.length === 0 && selectedField !== '') {
      setSelectedField('');
    }
  }, [fields, selectedField]);

  useEffect(() => {
    const onMove = (e: MouseEvent) => {
      if (!dragRef.current) return;
      const dx = e.clientX - dragRef.current.startX;
      const dy = e.clientY - dragRef.current.startY;
      const maxX = typeof window !== 'undefined' ? window.innerWidth - 260 : 1200;
      const maxY = typeof window !== 'undefined' ? window.innerHeight - 120 : 800;
      setPos({
        x: Math.max(8, Math.min(maxX, dragRef.current.origX + dx)),
        y: Math.max(48, Math.min(maxY, dragRef.current.origY + dy)),
      });
    };
    const onUp = () => {
      dragRef.current = null;
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, []);

  if (!visible) return null;

  const isSelectedText = Boolean(
    selectedObject &&
      (selectedObject.type === 'i-text' ||
        selectedObject.type === 'text' ||
        selectedObject.type === 'textbox')
  );
  const isSelectedMergeObj = Boolean(selectedObject && (selectedObject as any).printMergeField);
  const canUpdateSelected = Boolean(hasDataset && selectedField && (isSelectedText || isSelectedMergeObj));

  const selectedLabelPreview = isSelectedText
    ? String((selectedObject as any).text || '').replace(/\s+/g, ' ').slice(0, 26)
    : isSelectedMergeObj
    ? `<${(selectedObject as any).printMergeField}>`
    : '';

  const canMergeNow = Boolean(hasDataset && activeRecordsCount > 0 && !isMerging);

  return (
    <div
      style={{ left: `${pos.x}px`, top: `${pos.y}px` }}
      className={`fixed z-40 w-[292px] rounded-xs border shadow-xl select-none font-sans text-xs print:hidden ${
        isDark
          ? 'bg-[#3c3f45] border-[#5b6068] text-zinc-100'
          : 'bg-[#f0f0f0] border-[#a0a5ae] text-zinc-900'
      }`}
    >
      {/* Draggable Title Bar (No backdrop blur, canvas stays crystal clear) */}
      <div
        onMouseDown={(e) => {
          dragRef.current = {
            startX: e.clientX,
            startY: e.clientY,
            origX: pos.x,
            origY: pos.y,
          };
        }}
        className={`px-3 py-1.5 flex items-center justify-between border-b cursor-move ${
          isDark ? 'bg-[#31343a] border-[#52565e]' : 'bg-[#ffffff] border-[#d4d6db]'
        }`}
      >
        <span className="font-medium text-[12px]">Print Merge</span>
        <button
          type="button"
          onMouseDown={(e) => e.stopPropagation()}
          onClick={onCloseToolbar}
          title="Close Print Merge"
          className={`p-0.5 rounded cursor-pointer ${
            isDark ? 'hover:bg-zinc-700 text-zinc-300' : 'hover:bg-zinc-200 text-zinc-700'
          }`}
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Body */}
      <div className="p-3 space-y-2.5">
        {/* Create / Edit Row */}
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            disabled={hasDataset}
            onClick={onCreateDataSource}
            title={hasDataset ? 'Data source loaded (click Edit to modify or load another file)' : 'Open Print Merge Wizard to create or load CSV'}
            className={`h-7 px-3 rounded-xs border text-[11.5px] font-normal cursor-pointer disabled:opacity-45 disabled:cursor-default ${
              isDark
                ? 'bg-[#464a52] hover:bg-[#525761] border-[#616670] text-zinc-100'
                : 'bg-[#e1e1e1] hover:bg-[#e5f1fb] border-[#adadad] hover:border-[#0078d7] text-zinc-900'
            }`}
          >
            Create
          </button>
          <button
            type="button"
            disabled={!hasDataset}
            onClick={onEditDataSource}
            title="Edit Print Merge data source, columns, or CSV file"
            className={`h-7 px-3 rounded-xs border text-[11.5px] font-normal cursor-pointer disabled:opacity-45 disabled:cursor-default ${
              isDark
                ? 'bg-[#464a52] hover:bg-[#525761] border-[#616670] text-zinc-100'
                : 'bg-[#e1e1e1] hover:bg-[#e5f1fb] border-[#adadad] hover:border-[#0078d7] text-zinc-900'
            }`}
          >
            Edit
          </button>
        </div>

        <div className={`h-px ${isDark ? 'bg-zinc-600' : 'bg-zinc-300'}`} />

        {/* Field Type Radios: Text / Image / QR code */}
        <div className="flex items-center justify-between px-0.5 text-[11.5px]">
          <label className="flex items-center gap-1.5 cursor-pointer">
            <input
              type="radio"
              name="pm-field-type"
              checked={fieldType === 'text'}
              onChange={() => setFieldType('text')}
              className="accent-[#0078d7]"
            />
            <span>Text</span>
          </label>
          <label className="flex items-center gap-1.5 cursor-pointer">
            <input
              type="radio"
              name="pm-field-type"
              checked={fieldType === 'image'}
              onChange={() => setFieldType('image')}
              className="accent-[#0078d7]"
            />
            <span>Image</span>
          </label>
          <label className="flex items-center gap-1.5 cursor-pointer">
            <input
              type="radio"
              name="pm-field-type"
              checked={fieldType === 'qr'}
              onChange={() => setFieldType('qr')}
              className="accent-[#0078d7]"
            />
            <span>QR code</span>
          </label>
        </div>

        {/* Data source columns fieldset */}
        <fieldset
          className={`border rounded-xs px-2.5 pb-2.5 pt-1.5 space-y-2 ${
            isDark ? 'border-zinc-600' : 'border-zinc-300'
          }`}
        >
          <legend className="px-1 text-[11px] font-normal">Data source columns</legend>

          <select
            value={selectedField}
            disabled={!hasDataset}
            onChange={(e) => setSelectedField(e.target.value)}
            className={`w-full h-7 px-2 text-[11.5px] rounded-xs border outline-none disabled:opacity-50 ${
              isDark
                ? 'bg-[#2a2d33] border-[#555a63] text-zinc-100 focus:border-[#0078d7]'
                : 'bg-white border-zinc-400 text-zinc-900 focus:border-[#0078d7]'
            }`}
          >
            {!hasDataset ? (
              <option value="">No data source loaded</option>
            ) : (
              fields.map((f) => (
                <option key={f} value={f}>
                  {f}
                </option>
              ))
            )}
          </select>

          <button
            type="button"
            disabled={!hasDataset || !selectedField || isMerging}
            onClick={() => selectedField && onInsertField(selectedField, fieldType)}
            title="Insert selected column placeholder onto the active canvas"
            className={`w-full h-7 px-3 rounded-xs border text-[11.5px] font-normal cursor-pointer disabled:opacity-45 disabled:cursor-default ${
              isDark
                ? 'bg-[#464a52] hover:bg-[#525761] border-[#616670] text-zinc-100'
                : 'bg-[#e1e1e1] hover:bg-[#e5f1fb] border-[#adadad] hover:border-[#0078d7] text-zinc-900'
            }`}
          >
            Insert Field
          </button>

          <button
            type="button"
            disabled={!canUpdateSelected || isMerging}
            onClick={() => selectedField && onUpdateField(selectedField, fieldType)}
            title="Replace the currently selected text/placeholder on canvas with the chosen field while preserving its font, color, size, and alignment"
            className={`w-full h-7 px-3 rounded-xs border text-[11.5px] font-normal cursor-pointer disabled:opacity-45 disabled:cursor-default ${
              canUpdateSelected
                ? 'bg-[#0078d7] hover:bg-[#0063b1] border-[#005a9e] text-white font-medium'
                : isDark
                ? 'bg-[#464a52] border-[#616670] text-zinc-300'
                : 'bg-[#e1e1e1] border-[#adadad] text-zinc-700'
            }`}
          >
            Update Field
          </button>
        </fieldset>

        {/* Live Field Placement / Update Prompt */}
        <div
          className={`px-2 py-1.5 rounded-xs border text-[10.5px] leading-snug ${
            isDark
              ? 'bg-[#2f3238] border-zinc-600 text-zinc-300'
              : 'bg-white border-zinc-300 text-zinc-700'
          }`}
        >
          {!hasDataset ? (
            <span>
              Click <strong>Create</strong> to load a CSV file or enter data rows.
            </span>
          ) : canUpdateSelected ? (
            <span>
              Selected: <strong>&ldquo;{selectedLabelPreview}&rdquo;</strong> — click{' '}
              <strong>Update Field</strong> to replace with <strong>&lt;{selectedField}&gt;</strong>.
            </span>
          ) : placedFieldsCount === 0 ? (
            <span>
              Click <strong>Insert Field</strong> to place <strong>&lt;{selectedField}&gt;</strong>, or select existing text on canvas and click <strong>Update Field</strong>.
            </span>
          ) : (
            <span>
              <strong>{placedFieldsCount}</strong> merge {placedFieldsCount === 1 ? 'field' : 'fields'} placed ({activeRecordsCount}{' '}
              {activeRecordsCount === 1 ? 'record' : 'records'} ready).
            </span>
          )}
        </div>

        <div className={`h-px ${isDark ? 'bg-zinc-600' : 'bg-zinc-300'}`} />

        {/* Merge Actions */}
        <div className="space-y-2">
          <button
            type="button"
            disabled={!canMergeNow}
            onClick={onMergeToNewDocument}
            className={`w-full h-7 px-3 rounded-xs border text-[11.5px] font-normal cursor-pointer disabled:opacity-45 disabled:cursor-default ${
              isDark
                ? 'bg-[#464a52] hover:bg-[#525761] border-[#616670] text-zinc-100'
                : 'bg-[#e1e1e1] hover:bg-[#e5f1fb] border-[#adadad] hover:border-[#0078d7] text-zinc-900'
            }`}
          >
            {isMerging ? 'Merging...' : 'Create Merged Document'}
          </button>
          <button
            type="button"
            disabled={!canMergeNow}
            onClick={onPerformPrintMerge}
            className={`w-full h-7 px-3 rounded-xs border text-[11.5px] font-normal cursor-pointer disabled:opacity-45 disabled:cursor-default ${
              isDark
                ? 'bg-[#464a52] hover:bg-[#525761] border-[#616670] text-zinc-100'
                : 'bg-[#e1e1e1] hover:bg-[#e5f1fb] border-[#adadad] hover:border-[#0078d7] text-zinc-900'
            }`}
          >
            Print Merged Document...
          </button>
        </div>
      </div>
    </div>
  );
};
