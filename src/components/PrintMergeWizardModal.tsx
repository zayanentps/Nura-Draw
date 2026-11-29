import React, { useEffect, useRef, useState } from 'react';
import { FileSpreadsheet, FolderOpen, Plus, Trash2, CheckCircle2, AlertTriangle, X, ChevronLeft, ChevronRight } from 'lucide-react';
import { PrintMergeDataset, parseDelimitedText } from '../utils/printMergeEngine';
import { ThemeMode } from '../types';

interface PrintMergeWizardModalProps {
  isOpen: boolean;
  onClose: () => void;
  onFinish: (dataset: PrintMergeDataset) => void;
  initialDataset?: PrintMergeDataset | null;
  theme?: ThemeMode;
}

type WizardStep = 1 | 2 | 3;

export const PrintMergeWizardModal: React.FC<PrintMergeWizardModalProps> = ({
  isOpen,
  onClose,
  onFinish,
  initialDataset = null,
  theme = 'light',
}) => {
  const isDark = theme === 'dark';
  const [step, setStep] = useState<WizardStep>(1);
  const [sourceType, setSourceType] = useState<'file' | 'manual'>('file');
  const [fileFilter, setFileFilter] = useState<'csv' | 'tsv' | 'all'>('csv');
  const [fileName, setFileName] = useState<string>('');
  const [fields, setFields] = useState<string[]>(['Name', 'Designation', 'ID_No']);
  const [records, setRecords] = useState<Record<string, string>[]>([
    { Name: 'Aarav Sharma', Designation: 'Senior Designer', ID_No: 'ND-101' },
    { Name: 'Priya Verma', Designation: 'Lead Illustrator', ID_No: 'ND-102' },
    { Name: 'Rohan Patel', Designation: 'Print Specialist', ID_No: 'ND-103' },
  ]);
  const [selectedRows, setSelectedRows] = useState<number[]>([]);
  const [blankColumnsSkipped, setBlankColumnsSkipped] = useState<number>(0);
  const [parseError, setParseError] = useState<string>('');
  const [newColInput, setNewColInput] = useState<string>('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setParseError('');
    if (initialDataset && initialDataset.fields.length > 0) {
      setSourceType(initialDataset.sourceType);
      setFileName(initialDataset.fileName);
      setFields([...initialDataset.fields]);
      setRecords(initialDataset.records.map((r) => ({ ...r })));
      setSelectedRows(
        initialDataset.selectedRowIndices && initialDataset.selectedRowIndices.length > 0
          ? [...initialDataset.selectedRowIndices]
          : initialDataset.records.map((_, i) => i)
      );
      setBlankColumnsSkipped(0);
      setStep(initialDataset.records.length > 0 ? 3 : 1);
    } else {
      setStep(1);
      setSourceType('file');
      setFileFilter('csv');
      setFileName('');
      setFields(['Name', 'Designation', 'ID_No']);
      setRecords([
        { Name: 'Aarav Sharma', Designation: 'Senior Designer', ID_No: 'ND-101' },
        { Name: 'Priya Verma', Designation: 'Lead Illustrator', ID_No: 'ND-102' },
        { Name: 'Rohan Patel', Designation: 'Print Specialist', ID_No: 'ND-103' },
      ]);
      setSelectedRows([0, 1, 2]);
      setBlankColumnsSkipped(0);
    }
  }, [isOpen, initialDataset]);

  if (!isOpen) return null;

  const acceptExt =
    fileFilter === 'csv'
      ? '.csv,text/csv'
      : fileFilter === 'tsv'
      ? '.tsv,.txt,text/tab-separated-values'
      : '.csv,.tsv,.txt,text/csv';

  const handleBrowseFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setParseError('');
    try {
      const text = await file.text();
      const delimiter = fileFilter === 'tsv' ? '\t' : fileFilter === 'csv' ? ',' : 'auto';
      const parsed = parseDelimitedText(text, delimiter);
      if (parsed.fields.length === 0) {
        setParseError('No header column names found in the selected file.');
        return;
      }
      if (parsed.records.length === 0) {
        setParseError('Header row was read, but no data rows were found below it.');
        return;
      }
      setFileName(file.name);
      setFields(parsed.fields);
      setRecords(parsed.records);
      setSelectedRows(parsed.records.map((_, i) => i));
      setBlankColumnsSkipped(parsed.blankColumnsSkipped);
    } catch {
      setParseError('Could not read the selected file. Please ensure it is saved as CSV (Comma Delimited).');
    }
  };

  const handleAddManualColumn = () => {
    const col = newColInput.trim();
    if (!col) return;
    if (fields.includes(col)) {
      setParseError(`Field "${col}" already exists.`);
      return;
    }
    setParseError('');
    setFields((prev) => [...prev, col]);
    setRecords((prev) => prev.map((r) => ({ ...r, [col]: '' })));
    setNewColInput('');
  };

  const handleRemoveManualColumn = (col: string) => {
    if (fields.length <= 1) return;
    setFields((prev) => prev.filter((f) => f !== col));
    setRecords((prev) =>
      prev.map((r) => {
        const copy = { ...r };
        delete copy[col];
        return copy;
      })
    );
  };

  const handleAddManualRow = () => {
    const blankRow: Record<string, string> = {};
    fields.forEach((f) => {
      blankRow[f] = '';
    });
    const nextIdx = records.length;
    setRecords((prev) => [...prev, blankRow]);
    setSelectedRows((prev) => [...prev, nextIdx]);
  };

  const canProceedFromStep2 =
    sourceType === 'manual'
      ? fields.length > 0 && records.length > 0
      : Boolean(fileName) && fields.length > 0 && records.length > 0;

  const toggleRowSelection = (idx: number) => {
    setSelectedRows((prev) =>
      prev.includes(idx) ? prev.filter((i) => i !== idx) : [...prev, idx].sort((a, b) => a - b)
    );
  };

  const handleFinishWizard = () => {
    if (fields.length === 0 || records.length === 0) {
      setParseError('Please load a CSV file or enter at least one record before finishing.');
      return;
    }
    onFinish({
      sourceType,
      fileName: sourceType === 'file' ? fileName : 'Custom Print Merge Data',
      fields,
      records,
      selectedRowIndices: selectedRows.length > 0 ? selectedRows : records.map((_, i) => i),
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-[70] bg-black/20 flex items-center justify-center select-none font-sans p-4">
      <input
        ref={fileInputRef}
        type="file"
        accept={acceptExt}
        onChange={handleBrowseFile}
        className="hidden"
      />
      <div
        className={`w-[680px] max-w-[95vw] rounded-lg border shadow-2xl flex flex-col max-h-[88vh] overflow-hidden ${
          isDark ? 'bg-[#3c3f45] border-[#5b6068] text-zinc-100' : 'bg-[#f4f5f7] border-[#9ea4ae] text-zinc-900'
        }`}
      >
        {/* Title Bar */}
        <div
          className={`px-4 py-2.5 flex items-center justify-between border-b ${
            isDark ? 'bg-[#31343a] border-[#52565e]' : 'bg-[#e5e7eb] border-[#c4c8d0]'
          }`}
        >
          <div className="flex items-center gap-2">
            <FileSpreadsheet className="w-4 h-4 text-[#0078d7]" />
            <span className="text-xs font-bold">
              Print Merge Wizard — Step {step} of 3
            </span>
          </div>
          <button
            onClick={onClose}
            className={`p-1 rounded transition cursor-pointer ${
              isDark ? 'hover:bg-zinc-700 text-zinc-300' : 'hover:bg-zinc-300 text-zinc-700'
            }`}
            title="Close Wizard"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Step Indicator Strip */}
        <div
          className={`px-4 py-2 text-[11px] flex items-center gap-4 border-b ${
            isDark ? 'bg-[#36393f] border-[#50545c] text-zinc-300' : 'bg-white border-zinc-200 text-zinc-600'
          }`}
        >
          <button
            type="button"
            onClick={() => setStep(1)}
            className={`cursor-pointer hover:underline ${step === 1 ? 'font-bold text-[#0078d7]' : ''}`}
          >
            1. Data Source
          </button>
          <span>›</span>
          <button
            type="button"
            onClick={() => setStep(2)}
            className={`cursor-pointer hover:underline ${step === 2 ? 'font-bold text-[#0078d7]' : ''}`}
          >
            2. {sourceType === 'file' ? 'Import CSV File' : 'Create Text Data'}
          </button>
          <span>›</span>
          <button
            type="button"
            disabled={!canProceedFromStep2 && step < 3}
            onClick={() => setStep(3)}
            className={`cursor-pointer hover:underline disabled:opacity-45 disabled:no-underline ${step === 3 ? 'font-bold text-[#0078d7]' : ''}`}
          >
            3. Verify Fields &amp; Records
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 text-xs space-y-4">
          {step === 1 && (
            <div className="space-y-4">
              <div>
                <h3 className="text-sm font-semibold mb-1">Choose how to create your Print Merge data source</h3>
                <p className={`text-[11px] ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
                  Prepare an Excel/CSV sheet with column headers in row 1 (e.g., Name, Designation, ID_No), then import it below.
                </p>
              </div>

              <div className="space-y-2.5">
                <label
                  className={`flex items-start gap-3 p-3 rounded border cursor-pointer transition ${
                    sourceType === 'file'
                      ? isDark
                        ? 'border-[#0078d7] bg-[#0078d7]/15'
                        : 'border-[#0078d7] bg-blue-50/70'
                      : isDark
                      ? 'border-zinc-600 hover:border-zinc-500'
                      : 'border-zinc-300 bg-white hover:border-zinc-400'
                  }`}
                >
                  <input
                    type="radio"
                    name="pm-source-type"
                    checked={sourceType === 'file'}
                    onChange={() => setSourceType('file')}
                    className="mt-0.5 accent-[#0078d7]"
                  />
                  <div>
                    <div className="font-semibold">Import text from a file or an ODBC data source</div>
                    <div className={`text-[11px] mt-0.5 ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
                      Browse and load a Comma Separated Files (*.csv) or tab-delimited text file exported from Excel or Google Sheets.
                    </div>
                  </div>
                </label>

                <label
                  className={`flex items-start gap-3 p-3 rounded border cursor-pointer transition ${
                    sourceType === 'manual'
                      ? isDark
                        ? 'border-[#0078d7] bg-[#0078d7]/15'
                        : 'border-[#0078d7] bg-blue-50/70'
                      : isDark
                      ? 'border-zinc-600 hover:border-zinc-500'
                      : 'border-zinc-300 bg-white hover:border-zinc-400'
                  }`}
                >
                  <input
                    type="radio"
                    name="pm-source-type"
                    checked={sourceType === 'manual'}
                    onChange={() => setSourceType('manual')}
                    className="mt-0.5 accent-[#0078d7]"
                  />
                  <div>
                    <div className="font-semibold">Create new text</div>
                    <div className={`text-[11px] mt-0.5 ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
                      Enter custom field columns and records directly inside the Print Merge table editor.
                    </div>
                  </div>
                </label>
              </div>
            </div>
          )}

          {step === 2 && sourceType === 'file' && (
            <div className="space-y-4">
              <div>
                <h3 className="text-sm font-semibold mb-1">Select CSV / Data Source File</h3>
                <p className={`text-[11px] ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
                  Click File to browse for your CSV file saved from Excel (with no blank columns).
                </p>
              </div>

              <div
                className={`p-4 rounded border space-y-3 ${
                  isDark ? 'bg-[#31343a] border-[#52565e]' : 'bg-white border-zinc-300'
                }`}
              >
                <div className="space-y-1">
                  <label className="block text-[11px] font-medium">Data File</label>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      readOnly
                      value={fileName}
                      placeholder="No file selected — click File... to browse"
                      className={`flex-1 h-8 px-2.5 text-xs rounded border outline-none ${
                        isDark
                          ? 'bg-[#25282e] border-[#52565e] text-zinc-100 placeholder-zinc-500'
                          : 'bg-zinc-50 border-zinc-300 text-zinc-900 placeholder-zinc-400'
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="h-8 px-3 bg-[#0078d7] hover:bg-[#0063b1] text-white rounded text-xs font-semibold flex items-center gap-1.5 cursor-pointer shrink-0"
                    >
                      <FolderOpen className="w-3.5 h-3.5" />
                      <span>File...</span>
                    </button>
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="block text-[11px] font-medium">File type</label>
                  <select
                    value={fileFilter}
                    onChange={(e) => setFileFilter(e.target.value as 'csv' | 'tsv' | 'all')}
                    className={`w-full h-8 px-2 text-xs rounded border outline-none ${
                      isDark
                        ? 'bg-[#25282e] border-[#52565e] text-zinc-100'
                        : 'bg-white border-zinc-300 text-zinc-900'
                    }`}
                  >
                    <option value="csv">Comma Separated Files (*.csv)</option>
                    <option value="tsv">Tab Delimited Files (*.tsv; *.txt)</option>
                    <option value="all">All Data Files (*.csv; *.tsv; *.txt)</option>
                  </select>
                </div>
              </div>

              {fileName && fields.length > 0 && (
                <div
                  className={`p-3 rounded border flex items-start gap-2.5 ${
                    isDark
                      ? 'bg-emerald-950/35 border-emerald-700/70 text-emerald-200'
                      : 'bg-emerald-50 border-emerald-300 text-emerald-900'
                  }`}
                >
                  <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                  <div className="space-y-0.5 text-[11px]">
                    <div className="font-semibold">
                      Loaded &ldquo;{fileName}&rdquo; — {fields.length} field(s), {records.length} record(s)
                    </div>
                    <div>
                      Detected fields: {fields.join(', ')}
                    </div>
                    {blankColumnsSkipped > 0 && (
                      <div className="flex items-center gap-1 text-amber-500">
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                        <span>Skipped {blankColumnsSkipped} blank column(s) with empty header names.</span>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {step === 2 && sourceType === 'manual' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold">Edit Print Merge Data Table</h3>
                  <p className={`text-[11px] ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
                    Add column fields and enter row values for each card or certificate.
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={newColInput}
                    onChange={(e) => setNewColInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleAddManualColumn();
                    }}
                    placeholder="New Field Name..."
                    className={`h-7 px-2 text-xs rounded border outline-none w-36 ${
                      isDark ? 'bg-[#25282e] border-[#52565e] text-zinc-100' : 'bg-white border-zinc-300 text-zinc-900'
                    }`}
                  />
                  <button
                    type="button"
                    onClick={handleAddManualColumn}
                    className="h-7 px-2.5 bg-[#0078d7] hover:bg-[#0063b1] text-white rounded text-[11px] font-medium flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                    Add Field
                  </button>
                </div>
              </div>

              <div className={`border rounded overflow-auto max-h-[260px] ${isDark ? 'border-zinc-600' : 'border-zinc-300'}`}>
                <table className="w-full text-[11px] border-collapse">
                  <thead className={isDark ? 'bg-[#2d3036]' : 'bg-zinc-100'}>
                    <tr>
                      <th className="px-2 py-1.5 border-b border-zinc-500/30 text-left w-8">#</th>
                      {fields.map((col) => (
                        <th key={col} className="px-2 py-1.5 border-b border-l border-zinc-500/30 text-left">
                          <div className="flex items-center justify-between gap-1">
                            <span>{col}</span>
                            {fields.length > 1 && (
                              <button
                                type="button"
                                onClick={() => handleRemoveManualColumn(col)}
                                className="text-red-400 hover:text-red-300 cursor-pointer"
                                title={`Remove column ${col}`}
                              >
                                <X className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        </th>
                      ))}
                      <th className="px-2 py-1.5 border-b border-l border-zinc-500/30 w-8" />
                    </tr>
                  </thead>
                  <tbody>
                    {records.map((rec, rIdx) => (
                      <tr key={rIdx} className={isDark ? 'bg-[#36393f]' : 'bg-white'}>
                        <td className="px-2 py-1 border-b border-zinc-500/20 text-zinc-400">{rIdx + 1}</td>
                        {fields.map((col) => (
                          <td key={col} className="p-1 border-b border-l border-zinc-500/20">
                            <input
                              type="text"
                              value={rec[col] || ''}
                              onChange={(e) => {
                                const val = e.target.value;
                                setRecords((prev) =>
                                  prev.map((row, idx) => (idx === rIdx ? { ...row, [col]: val } : row))
                                );
                              }}
                              className={`w-full px-1.5 py-0.5 rounded outline-none border border-transparent focus:border-[#0078d7] ${
                                isDark ? 'bg-[#292c32] text-zinc-100' : 'bg-zinc-50 text-zinc-900'
                              }`}
                            />
                          </td>
                        ))}
                        <td className="px-1 py-1 border-b border-l border-zinc-500/20 text-center">
                          {records.length > 1 && (
                            <button
                              type="button"
                              onClick={() => {
                                setRecords((prev) => prev.filter((_, idx) => idx !== rIdx));
                                setSelectedRows((prev) =>
                                  prev
                                    .filter((i) => i !== rIdx)
                                    .map((i) => (i > rIdx ? i - 1 : i))
                                );
                              }}
                              className="text-red-400 hover:text-red-300 cursor-pointer"
                              title="Delete row"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <button
                type="button"
                onClick={handleAddManualRow}
                className={`px-2.5 py-1 rounded text-[11px] font-medium border flex items-center gap-1 cursor-pointer ${
                  isDark
                    ? 'bg-[#31343a] border-zinc-600 hover:bg-zinc-700 text-zinc-200'
                    : 'bg-white border-zinc-300 hover:bg-zinc-100 text-zinc-800'
                }`}
              >
                <Plus className="w-3.5 h-3.5" />
                Add Record Row
              </button>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-3">
              <div>
                <h3 className="text-sm font-semibold mb-0.5">Verify Merge Fields &amp; Records</h3>
                <p className={`text-[11px] ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
                  All CSV column headers appear below. Click Finish to open the Print Merge Toolbar and insert fields onto your design.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {/* Column Headers List */}
                <div
                  className={`border rounded p-2.5 flex flex-col ${
                    isDark ? 'bg-[#31343a] border-zinc-600' : 'bg-white border-zinc-300'
                  }`}
                >
                  <div className="text-[11px] font-bold mb-1.5">Data Fields ({fields.length})</div>
                  <div className="space-y-1 max-h-[220px] overflow-y-auto">
                    {fields.map((f) => (
                      <div
                        key={f}
                        className={`px-2 py-1 rounded text-[11px] font-mono border ${
                          isDark
                            ? 'bg-[#26292f] border-zinc-600 text-sky-300'
                            : 'bg-blue-50/70 border-blue-200 text-blue-900'
                        }`}
                      >
                        &lt;{f}&gt;
                      </div>
                    ))}
                  </div>
                </div>

                {/* Records Table */}
                <div
                  className={`md:col-span-2 border rounded flex flex-col overflow-hidden ${
                    isDark ? 'bg-[#31343a] border-zinc-600' : 'bg-white border-zinc-300'
                  }`}
                >
                  <div
                    className={`px-2.5 py-1.5 border-b flex items-center justify-between text-[11px] ${
                      isDark ? 'bg-[#2b2e34] border-zinc-600' : 'bg-zinc-100 border-zinc-200'
                    }`}
                  >
                    <span className="font-bold">
                      Records ({selectedRows.length} of {records.length} selected)
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedRows(records.map((_, i) => i))}
                        className="text-[#0078d7] hover:underline cursor-pointer"
                      >
                        Select All
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelectedRows([])}
                        className="text-zinc-400 hover:underline cursor-pointer"
                      >
                        Clear
                      </button>
                    </div>
                  </div>
                  <div className="overflow-auto max-h-[220px]">
                    <table className="w-full text-[11px] border-collapse">
                      <thead className={isDark ? 'bg-[#2a2d33]' : 'bg-zinc-50'}>
                        <tr>
                          <th className="px-2 py-1 border-b border-zinc-500/25 text-left w-7" />
                          <th className="px-2 py-1 border-b border-zinc-500/25 text-left w-8">#</th>
                          {fields.map((f) => (
                            <th key={f} className="px-2 py-1 border-b border-l border-zinc-500/25 text-left whitespace-nowrap">
                              {f}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {records.map((rec, idx) => (
                          <tr
                            key={idx}
                            onClick={() => toggleRowSelection(idx)}
                            className={`cursor-pointer ${
                              isDark ? 'hover:bg-zinc-700/40' : 'hover:bg-blue-50/50'
                            }`}
                          >
                            <td className="px-2 py-1 border-b border-zinc-500/20">
                              <input
                                type="checkbox"
                                checked={selectedRows.includes(idx)}
                                onChange={() => toggleRowSelection(idx)}
                                onClick={(e) => e.stopPropagation()}
                                className="accent-[#0078d7]"
                              />
                            </td>
                            <td className="px-2 py-1 border-b border-zinc-500/20 text-zinc-400">{idx + 1}</td>
                            {fields.map((f) => (
                              <td key={f} className="px-2 py-1 border-b border-l border-zinc-500/20 truncate max-w-[140px]">
                                {rec[f]}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </div>
          )}

          {parseError && (
            <div className="p-2.5 rounded border border-red-400 bg-red-500/15 text-red-400 text-[11px]">
              {parseError}
            </div>
          )}
        </div>

        {/* Footer Buttons */}
        <div
          className={`px-4 py-3 border-t flex items-center justify-between ${
            isDark ? 'bg-[#31343a] border-[#52565e]' : 'bg-[#e5e7eb] border-[#c4c8d0]'
          }`}
        >
          <button
            type="button"
            onClick={onClose}
            className={`px-3 py-1.5 rounded text-xs border cursor-pointer ${
              isDark
                ? 'bg-[#3d4047] border-zinc-600 hover:bg-zinc-700 text-zinc-200'
                : 'bg-white border-zinc-300 hover:bg-zinc-100 text-zinc-800'
            }`}
          >
            Cancel
          </button>

          <div className="flex items-center gap-2">
            {step > 1 && (
              <button
                type="button"
                onClick={() => setStep((s) => (s === 3 ? 2 : 1))}
                className={`px-3 py-1.5 rounded text-xs border flex items-center gap-1 cursor-pointer ${
                  isDark
                    ? 'bg-[#3d4047] border-zinc-600 hover:bg-zinc-700 text-zinc-200'
                    : 'bg-white border-zinc-300 hover:bg-zinc-100 text-zinc-800'
                }`}
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                Back
              </button>
            )}
            {step < 3 ? (
              <button
                type="button"
                disabled={step === 2 && !canProceedFromStep2}
                onClick={() => {
                  setParseError('');
                  setStep((s) => (s === 1 ? 2 : 3));
                }}
                className="px-4 py-1.5 rounded text-xs font-semibold bg-[#0078d7] hover:bg-[#0063b1] disabled:opacity-45 text-white flex items-center gap-1 cursor-pointer disabled:cursor-not-allowed"
              >
                Next
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            ) : (
              <button
                type="button"
                onClick={handleFinishWizard}
                className="px-4 py-1.5 rounded text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer"
              >
                Finish
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
