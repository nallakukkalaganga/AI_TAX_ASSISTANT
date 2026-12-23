import React, { useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, FileUp, Loader2, ShieldCheck } from 'lucide-react';
import { dataApi } from '../lib/apiClient.ts';
import type { TaxProfileInput } from '../lib/taxTypes.ts';
import { formatINR } from '../lib/formatters.ts';
import { CurrencyField } from './CurrencyField.tsx';

interface DocumentImportViewProps {
  currentInput: TaxProfileInput;
  onImportToProfile: (nextInput: TaxProfileInput, summaryMsg: string) => void;
}

interface EditableExtraction {
  documentType: string;
  employerName: string;
  employeeName: string;
  financialYearDetected: string;
  grossSalary: number;
  basicSalary: number;
  hraReceived: number;
  specialAllowanceAndBonus: number;
  professionalTax: number;
  sec80C: number;
  sec80CCD1B: number;
  sec80CCD2: number;
  sec80D: number;
  sec80EEducationLoan: number;
  sec80GDonations: number;
  homeLoanInterest24b: number;
  tdsDeducted: number;
  extractionNotes: string[];
}

const MAX_BYTES = 6 * 1024 * 1024;

export const DocumentImportView: React.FC<DocumentImportViewProps> = ({
  currentInput,
  onImportToProfile,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [consented, setConsented] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [errorIsQuota, setErrorIsQuota] = useState(false);
  const [extracted, setExtracted] = useState<EditableExtraction | null>(null);
  const [importMode, setImportMode] = useState<'merge' | 'replace'>('merge');
  const [confirming, setConfirming] = useState(false);
  const [importedMsg, setImportedMsg] = useState<string | null>(null);

  const hasExistingIncome =
    currentInput.income.basicSalary > 0 ||
    currentInput.income.specialAllowanceAndBonus > 0 ||
    currentInput.income.hraReceived > 0;

  const handleFilePick = (file: File | null) => {
    setErrorMsg(null);
    setExtracted(null);
    setConfirming(false);
    setImportedMsg(null);
    if (!file) {
      setSelectedFile(null);
      return;
    }
    if (file.type && file.type !== 'application/pdf') {
      setErrorMsg('Only PDF files (.pdf) are supported for Form 16 or salary slip extraction.');
      setSelectedFile(null);
      return;
    }
    if (!file.name.toLowerCase().endsWith('.pdf')) {
      setErrorMsg('Please select a file ending with .pdf.');
      setSelectedFile(null);
      return;
    }
    if (file.size === 0) {
      setErrorMsg('The selected PDF file appears empty.');
      setSelectedFile(null);
      return;
    }
    if (file.size > MAX_BYTES) {
      setErrorMsg('PDF file exceeds the 6 MB maximum size limit.');
      setSelectedFile(null);
      return;
    }
    setSelectedFile(file);
  };

  const readFileAsBase64 = (file: File): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const result = typeof reader.result === 'string' ? reader.result : '';
        const base64 = result.includes(',') ? result.split(',')[1] : result;
        resolve(base64);
      };
      reader.onerror = () => reject(new Error('Could not read the selected file.'));
      reader.readAsDataURL(file);
    });

  const handleExtract = async () => {
    if (!selectedFile) {
      setErrorMsg('Please choose a PDF file first.');
      return;
    }
    if (!consented) {
      setErrorMsg('Please tick the privacy consent checkbox before uploading.');
      return;
    }

    setLoading(true);
    setErrorMsg(null);
    setErrorIsQuota(false);
    setImportedMsg(null);
    try {
      const base64Data = await readFileAsBase64(selectedFile);
      const res = await dataApi.extractDocument({
        fileName: selectedFile.name,
        mimeType: 'application/pdf',
        base64Data,
        userConsented: true,
      });

      const grossFallback = res.grossSalary ?? 0;
      const basic = res.basicSalary ?? 0;
      const hra = res.hraReceived ?? 0;
      const special =
        res.specialAllowanceAndBonus ??
        (grossFallback > 0 && basic === 0 && hra === 0 ? grossFallback : 0);

      setExtracted({
        documentType: res.documentType || 'Form 16 / Salary Slip',
        employerName: res.employerName ?? '',
        employeeName: res.employeeName ?? '',
        financialYearDetected: res.financialYearDetected ?? '',
        grossSalary: grossFallback,
        basicSalary: basic,
        hraReceived: hra,
        specialAllowanceAndBonus: special,
        professionalTax: res.professionalTax ?? 0,
        sec80C: res.sec80C ?? 0,
        sec80CCD1B: res.sec80CCD1B ?? 0,
        sec80CCD2: res.sec80CCD2 ?? 0,
        sec80D: res.sec80D ?? 0,
        sec80EEducationLoan: res.sec80EEducationLoan ?? 0,
        sec80GDonations: res.sec80GDonations ?? 0,
        homeLoanInterest24b: res.homeLoanInterest24b ?? 0,
        tdsDeducted: res.tdsDeducted ?? 0,
        extractionNotes: res.extractionNotes ?? [],
      });
    } catch (err) {
      const apiErr = err as { status?: number; code?: string } | null;
      setErrorIsQuota(apiErr?.status === 429 || apiErr?.code === 'AI_QUOTA_EXCEEDED');
      setErrorMsg(err instanceof Error ? err.message : 'Unable to extract fields from this PDF.');
    } finally {
      setLoading(false);
    }
  };

  const applyExtraction = () => {
    if (!extracted) return;
    const next = structuredClone(currentInput);

    if (importMode === 'replace') {
      next.income.isSalaried = true;
      next.income.basicSalary = extracted.basicSalary;
      next.income.dearnessAllowance = 0;
      next.income.hraReceived = extracted.hraReceived;
      next.income.specialAllowanceAndBonus = extracted.specialAllowanceAndBonus;
      next.income.otherTaxableSalary = 0;
      next.deductions.professionalTax = extracted.professionalTax;
      next.deductions.sec80CEpf = 0;
      next.deductions.sec80CPpf = 0;
      next.deductions.sec80CElss = 0;
      next.deductions.sec80CLicAndTerm = 0;
      next.deductions.sec80CHomeLoanPrincipal = 0;
      next.deductions.sec80COther = extracted.sec80C;
      next.deductions.sec80CCD1B = extracted.sec80CCD1B;
      next.deductions.sec80CCD2 = extracted.sec80CCD2;
      next.deductions.sec80DSelfAndFamily = extracted.sec80D;
      next.deductions.sec80EEducationLoan = extracted.sec80EEducationLoan;
      next.deductions.sec80GDonations = extracted.sec80GDonations;
      next.deductions.selfOccupiedHomeLoanInterest = extracted.homeLoanInterest24b;
      next.deductions.tdsAlreadyPaid = extracted.tdsDeducted;
    } else {
      next.income.isSalaried = true;
      if (extracted.basicSalary > 0) next.income.basicSalary = extracted.basicSalary;
      if (extracted.hraReceived > 0) next.income.hraReceived = extracted.hraReceived;
      if (extracted.specialAllowanceAndBonus > 0) {
        next.income.specialAllowanceAndBonus = extracted.specialAllowanceAndBonus;
      }
      if (extracted.professionalTax > 0) next.deductions.professionalTax = extracted.professionalTax;
      if (extracted.sec80C > 0) next.deductions.sec80COther = extracted.sec80C;
      if (extracted.sec80CCD1B > 0) next.deductions.sec80CCD1B = extracted.sec80CCD1B;
      if (extracted.sec80CCD2 > 0) next.deductions.sec80CCD2 = extracted.sec80CCD2;
      if (extracted.sec80D > 0) next.deductions.sec80DSelfAndFamily = extracted.sec80D;
      if (extracted.sec80EEducationLoan > 0) {
        next.deductions.sec80EEducationLoan = extracted.sec80EEducationLoan;
      }
      if (extracted.sec80GDonations > 0) next.deductions.sec80GDonations = extracted.sec80GDonations;
      if (extracted.homeLoanInterest24b > 0) {
        next.deductions.selfOccupiedHomeLoanInterest = extracted.homeLoanInterest24b;
      }
      if (extracted.tdsDeducted > 0) next.deductions.tdsAlreadyPaid = extracted.tdsDeducted;
    }

    const msg = `Imported verified figures (${importMode}) from ${extracted.documentType}.`;
    onImportToProfile(next, msg);
    setConfirming(false);
    setImportedMsg(msg);
  };

  return (
    <div className="space-y-6">
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="space-y-1">
          <h1 className="text-xl font-semibold tracking-tight text-slate-900">
            Form 16 / Salary Slip Upload
          </h1>
          <p className="text-xs text-slate-500 max-w-2xl">
            Upload an unencrypted Form 16 (Part A/B) or Salary Slip PDF (max 6 MB) to extract salary, deduction, and TDS figures for manual review before importing into your tax calculator.
          </p>
        </div>

        <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 flex items-start gap-2.5 text-xs text-slate-700">
          <ShieldCheck className="w-4 h-4 text-teal-700 shrink-0 mt-0.5" />
          <p className="leading-relaxed">
            <strong>Privacy Guarantee:</strong> Uploaded PDFs are processed strictly in memory and are <strong>never saved</strong> to SQLite or disk. Final tax figures are always recalculated locally by the verified FY 2025–26 tax engine.
          </p>
        </div>

        {/* File Picker */}
        <div className="flex flex-col sm:flex-row sm:items-center gap-3">
          <input
            ref={fileInputRef}
            type="file"
            accept="application/pdf,.pdf"
            className="hidden"
            onChange={(e) => handleFilePick(e.target.files?.[0] ?? null)}
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="px-4 py-2.5 text-xs font-medium text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg flex items-center justify-center gap-2 cursor-pointer"
          >
            <FileUp className="w-4 h-4 text-teal-700" />
            <span>{selectedFile ? 'Change PDF File' : 'Choose Form 16 / Salary Slip PDF'}</span>
          </button>
          {selectedFile && (
            <span className="text-xs text-slate-600 font-mono">
              {selectedFile.name} ({Math.max(1, Math.round(selectedFile.size / 1024))} KB)
            </span>
          )}
        </div>

        <label className="flex items-start gap-2 text-xs text-slate-700 cursor-pointer max-w-2xl">
          <input
            type="checkbox"
            checked={consented}
            onChange={(e) => setConsented(e.target.checked)}
            className="mt-0.5 rounded border-slate-300 text-teal-700"
          />
          <span>
            I consent to temporarily send this PDF over HTTPS to extract salary, deduction, and TDS fields for my review. I understand the file is not permanently stored.
          </span>
        </label>

        {errorMsg && (
          <div
            role="alert"
            className={`p-3 rounded-lg border text-xs flex flex-wrap items-start justify-between gap-2 ${
              errorIsQuota
                ? 'bg-amber-50 border-amber-200 text-amber-900'
                : 'bg-rose-50 border-rose-200 text-rose-800'
            }`}
          >
            <div className="flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
            {selectedFile && consented && (
              <button
                type="button"
                disabled={loading}
                onClick={() => void handleExtract()}
                className="font-medium underline underline-offset-2 whitespace-nowrap cursor-pointer"
              >
                Retry
              </button>
            )}
          </div>
        )}

        {importedMsg && (
          <div className="p-3 rounded-lg bg-teal-50 border border-teal-200 text-xs text-teal-900 flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-teal-700" />
            <span>{importedMsg}</span>
          </div>
        )}

        <div>
          <button
            type="button"
            disabled={loading || !selectedFile || !consented}
            onClick={() => void handleExtract()}
            className="px-4 py-2 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 disabled:bg-slate-300 rounded-lg flex items-center gap-2 cursor-pointer"
          >
            {loading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>{loading ? 'Extracting Figures…' : 'Extract Fields for Verification'}</span>
          </button>
        </div>
      </section>

      {/* Editable Verification Step */}
      {extracted && (
        <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2 pb-3 border-b border-slate-100">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Verify Extracted Figures Before Importing
              </h2>
              <p className="text-xs text-slate-500">
                Detected: {extracted.documentType}
                {extracted.employerName ? ` · ${extracted.employerName}` : ''}
                {extracted.financialYearDetected ? ` · ${extracted.financialYearDetected}` : ''}
              </p>
            </div>
            <span className="text-[11px] text-amber-700 font-medium">
              Review every rupee value manually
            </span>
          </div>

          {extracted.extractionNotes.length > 0 && (
            <ul className="list-disc pl-5 text-xs text-slate-600 space-y-1 bg-slate-50 p-3 rounded-lg border border-slate-100">
              {extracted.extractionNotes.map((n, i) => (
                <li key={i}>{n}</li>
              ))}
            </ul>
          )}

          {hasExistingIncome && (
            <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
              <span>
                Your active profile already has salary entries (Basic{' '}
                {formatINR(currentInput.income.basicSalary)}, Special{' '}
                {formatINR(currentInput.income.specialAllowanceAndBonus)}). Choose <strong>Merge</strong> to update only extracted non-zero fields or <strong>Replace</strong> to overwrite salary/deductions cleanly without double-counting.
              </span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <CurrencyField
              id="doc-basic"
              label="Basic Salary"
              value={extracted.basicSalary}
              onChange={(v) => setExtracted((p) => (p ? { ...p, basicSalary: v } : p))}
            />
            <CurrencyField
              id="doc-hra"
              label="HRA Received"
              value={extracted.hraReceived}
              onChange={(v) => setExtracted((p) => (p ? { ...p, hraReceived: v } : p))}
            />
            <CurrencyField
              id="doc-special"
              label="Special Allowance & Bonus"
              value={extracted.specialAllowanceAndBonus}
              onChange={(v) => setExtracted((p) => (p ? { ...p, specialAllowanceAndBonus: v } : p))}
            />
            <CurrencyField
              id="doc-pt"
              label="Professional Tax"
              value={extracted.professionalTax}
              onChange={(v) => setExtracted((p) => (p ? { ...p, professionalTax: v } : p))}
            />
            <CurrencyField
              id="doc-80c"
              label="Section 80C Total"
              value={extracted.sec80C}
              onChange={(v) => setExtracted((p) => (p ? { ...p, sec80C: v } : p))}
            />
            <CurrencyField
              id="doc-80ccd1b"
              label="Self NPS u/s 80CCD(1B)"
              value={extracted.sec80CCD1B}
              onChange={(v) => setExtracted((p) => (p ? { ...p, sec80CCD1B: v } : p))}
            />
            <CurrencyField
              id="doc-80ccd2"
              label="Employer NPS u/s 80CCD(2)"
              value={extracted.sec80CCD2}
              onChange={(v) => setExtracted((p) => (p ? { ...p, sec80CCD2: v } : p))}
            />
            <CurrencyField
              id="doc-80d"
              label="Health Insurance u/s 80D"
              value={extracted.sec80D}
              onChange={(v) => setExtracted((p) => (p ? { ...p, sec80D: v } : p))}
            />
            <CurrencyField
              id="doc-24b"
              label="Home Loan Interest u/s 24(b)"
              value={extracted.homeLoanInterest24b}
              onChange={(v) => setExtracted((p) => (p ? { ...p, homeLoanInterest24b: v } : p))}
            />
            <CurrencyField
              id="doc-80e"
              label="Education Loan u/s 80E"
              value={extracted.sec80EEducationLoan}
              onChange={(v) => setExtracted((p) => (p ? { ...p, sec80EEducationLoan: v } : p))}
            />
            <CurrencyField
              id="doc-80g"
              label="Donations u/s 80G"
              value={extracted.sec80GDonations}
              onChange={(v) => setExtracted((p) => (p ? { ...p, sec80GDonations: v } : p))}
            />
            <CurrencyField
              id="doc-tds"
              label="TDS Already Deducted"
              value={extracted.tdsDeducted}
              onChange={(v) => setExtracted((p) => (p ? { ...p, tdsDeducted: v } : p))}
            />
          </div>

          <div className="pt-4 border-t border-slate-100 space-y-3">
            <div className="flex flex-wrap items-center gap-5 text-xs text-slate-700">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="radio"
                  name="doc-import-mode"
                  checked={importMode === 'merge'}
                  onChange={() => setImportMode('merge')}
                />
                <span>Merge (update non-zero extracted fields only)</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="radio"
                  name="doc-import-mode"
                  checked={importMode === 'replace'}
                  onChange={() => setImportMode('replace')}
                />
                <span>Replace salary &amp; deduction entries</span>
              </label>
            </div>

            {!confirming ? (
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setConfirming(true)}
                  className="px-4 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg cursor-pointer"
                >
                  Continue to Confirm Import
                </button>
                <button
                  type="button"
                  onClick={() => setExtracted(null)}
                  className="px-3 py-2 text-xs text-slate-600 hover:text-slate-900 cursor-pointer"
                >
                  Discard
                </button>
              </div>
            ) : (
              <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <span className="text-xs text-slate-800 font-medium">
                  Confirm importing these verified fields into &ldquo;{currentInput.profileName}&rdquo; using{' '}
                  <strong>{importMode}</strong> mode?
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={applyExtraction}
                    className="px-3.5 py-1.5 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-md cursor-pointer"
                  >
                    Confirm &amp; Import
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirming(false)}
                    className="px-3 py-1.5 text-xs text-slate-600 hover:text-slate-900 cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}

            <p className="text-[11px] text-slate-500">
              Disclaimer: Document extraction assists with data entry and can misread scanned tables or multi-page annexures. Always cross-check figures against your original Form 16 before filing your ITR.
            </p>
          </div>
        </section>
      )}
    </div>
  );
};
