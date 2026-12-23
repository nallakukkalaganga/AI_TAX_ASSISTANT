import React, { useMemo, useState } from 'react';
import { CalendarDays, CheckCircle2, Circle, Info, Save } from 'lucide-react';
import type { TaxComparisonResult, TaxProfileInput } from '../lib/taxTypes.ts';
import { formatINR } from '../lib/formatters.ts';
import { FY_LABEL } from '../lib/taxEngine.ts';

export interface AdvanceTaxPaymentItem {
  quarter: 'Q1' | 'Q2' | 'Q3' | 'Q4';
  paid: boolean;
  paidAmount: number;
  paidDate: string;
  notes: string;
}

interface AdvanceTaxViewProps {
  input: TaxProfileInput;
  result: TaxComparisonResult;
  payments: AdvanceTaxPaymentItem[];
  isAuthenticated: boolean;
  onSavePayments: (next: AdvanceTaxPaymentItem[]) => Promise<void>;
}

const STANDARD_SCHEDULE: Array<{
  quarter: 'Q1' | 'Q2' | 'Q3' | 'Q4';
  dueDate: string;
  cumulativePct: number;
  instalmentPct: number;
  label: string;
}> = [
  { quarter: 'Q1', dueDate: '15 Jun 2025', cumulativePct: 15, instalmentPct: 15, label: 'First Instalment' },
  { quarter: 'Q2', dueDate: '15 Sep 2025', cumulativePct: 45, instalmentPct: 30, label: 'Second Instalment' },
  { quarter: 'Q3', dueDate: '15 Dec 2025', cumulativePct: 75, instalmentPct: 30, label: 'Third Instalment' },
  { quarter: 'Q4', dueDate: '15 Mar 2026', cumulativePct: 100, instalmentPct: 25, label: 'Final Instalment' },
];

export const DEFAULT_ADVANCE_TAX_PAYMENTS: AdvanceTaxPaymentItem[] = STANDARD_SCHEDULE.map((s) => ({
  quarter: s.quarter,
  paid: false,
  paidAmount: 0,
  paidDate: '',
  notes: '',
}));

export const AdvanceTaxView: React.FC<AdvanceTaxViewProps> = ({
  input,
  result,
  payments,
  isAuthenticated,
  onSavePayments,
}) => {
  const [selectedRegime, setSelectedRegime] = useState<'recommended' | 'new' | 'old'>('recommended');
  const [hasBusinessIncome, setHasBusinessIncome] = useState(false);
  const [isPresumptive44AD, setIsPresumptive44AD] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const effectiveRegime =
    selectedRegime === 'recommended' ? result.recommendedRegime : selectedRegime;
  const activeComputation = effectiveRegime === 'new' ? result.newRegime : result.oldRegime;

  const grossTax = activeComputation.totalTax;
  const tdsDeducted = activeComputation.tdsAlreadyPaid;
  const netTaxAfterTds = Math.max(0, grossTax - tdsDeducted);

  const isSeniorResident =
    input.residency === 'resident' &&
    (input.ageGroup === 'senior' || input.ageGroup === 'superSenior');

  const exemptUnder207 = isSeniorResident && !hasBusinessIncome;
  const exemptUnder208Threshold = netTaxAfterTds < 10_000;
  const advanceTaxRequired = !exemptUnder207 && !exemptUnder208Threshold;

  const mergedPayments = useMemo(() => {
    const byQuarter = new Map(payments.map((p) => [p.quarter, p]));
    return STANDARD_SCHEDULE.map((s) => {
      const existing = byQuarter.get(s.quarter);
      return (
        existing ?? {
          quarter: s.quarter,
          paid: false,
          paidAmount: 0,
          paidDate: '',
          notes: '',
        }
      );
    });
  }, [payments]);

  const totalPaid = mergedPayments.reduce((sum, p) => sum + (p.paid ? p.paidAmount : 0), 0);
  const remainingBalance = Math.max(0, netTaxAfterTds - totalPaid);

  const activeSchedule = isPresumptive44AD
    ? [{ quarter: 'Q4' as const, dueDate: '15 Mar 2026', cumulativePct: 100, instalmentPct: 100, label: 'Presumptive u/s 44AD/44ADA (Single Instalment)' }]
    : STANDARD_SCHEDULE;

  const handleFieldChange = (
    quarter: 'Q1' | 'Q2' | 'Q3' | 'Q4',
    patch: Partial<AdvanceTaxPaymentItem>
  ) => {
    const next = mergedPayments.map((p) => (p.quarter === quarter ? { ...p, ...patch } : p));
    void onSavePayments(next);
  };

  const handleExplicitSave = async () => {
    setSaving(true);
    try {
      await onSavePayments(mergedPayments);
      setSavedNotice(
        isAuthenticated ? 'Advance tax payments saved to SQLite.' : 'Saved locally in your browser.'
      );
      window.setTimeout(() => setSavedNotice(null), 3000);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <CalendarDays className="w-5 h-5 text-teal-700" />
              <h1 className="text-xl font-semibold tracking-tight text-slate-900">
                Advance Tax Calendar ({FY_LABEL})
              </h1>
            </div>
            <p className="text-xs text-slate-500 max-w-2xl">
              Based on official Income Tax Department schedules under Sections 208, 211, 207(2), and 44AD/44ADA. Net liability is computed after subtracting TDS/TCS entered in the Tax Calculator.
            </p>
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleExplicitSave()}
            className="px-3.5 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{saving ? 'Saving…' : 'Save Schedule'}</span>
          </button>
        </div>

        {savedNotice && <p className="text-xs font-medium text-teal-700">{savedNotice}</p>}

        {/* Controls */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-3 border-t border-slate-100 text-xs">
          <div className="space-y-1">
            <label htmlFor="adv-regime" className="font-medium text-slate-700">
              Compute Using Regime
            </label>
            <select
              id="adv-regime"
              value={selectedRegime}
              onChange={(e) => setSelectedRegime(e.target.value as 'recommended' | 'new' | 'old')}
              className="w-full rounded-md border border-slate-200 px-3 py-2 text-xs bg-white text-slate-900"
            >
              <option value="recommended">
                Recommended ({result.recommendedRegime === 'new' ? 'New Regime' : 'Old Regime'})
              </option>
              <option value="new">New Tax Regime (u/s 115BAC)</option>
              <option value="old">Old Tax Regime</option>
            </select>
          </div>

          <label className="flex items-start gap-2 pt-5 cursor-pointer text-slate-700">
            <input
              type="checkbox"
              checked={hasBusinessIncome}
              onChange={(e) => {
                setHasBusinessIncome(e.target.checked);
                if (!e.target.checked) setIsPresumptive44AD(false);
              }}
              className="mt-0.5 rounded border-slate-300 text-teal-700"
            />
            <span>I have income from business or profession (relevant for senior citizens u/s 207(2))</span>
          </label>

          <label className="flex items-start gap-2 pt-5 cursor-pointer text-slate-700">
            <input
              type="checkbox"
              checked={isPresumptive44AD}
              disabled={!hasBusinessIncome}
              onChange={(e) => setIsPresumptive44AD(e.target.checked)}
              className="mt-0.5 rounded border-slate-300 text-teal-700 disabled:opacity-40"
            />
            <span className={!hasBusinessIncome ? 'text-slate-400' : ''}>
              Opted for presumptive taxation u/s 44AD / 44ADA (100% by 15 Mar 2026)
            </span>
          </label>
        </div>

        {/* Summary KPI Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 pt-3 border-t border-slate-100">
          <div>
            <div className="text-xs text-slate-500">Total Tax Liability</div>
            <div className="text-lg font-mono font-semibold tabular-nums text-slate-900 mt-0.5">
              {formatINR(grossTax)}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500">TDS / TCS Deducted</div>
            <div className="text-lg font-mono font-semibold tabular-nums text-slate-900 mt-0.5">
              {formatINR(tdsDeducted)}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500">Net Advance Tax Base</div>
            <div className="text-lg font-mono font-semibold tabular-nums text-teal-700 mt-0.5">
              {formatINR(netTaxAfterTds)}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500">Remaining Unpaid Balance</div>
            <div className="text-lg font-mono font-semibold tabular-nums text-slate-900 mt-0.5">
              {formatINR(remainingBalance)}
            </div>
          </div>
        </div>

        {/* Exemption Notice */}
        {!advanceTaxRequired && (
          <div className="p-4 rounded-lg bg-teal-50 border border-teal-200 flex items-start gap-2.5 text-xs text-teal-900">
            <Info className="w-4 h-4 shrink-0 mt-0.5 text-teal-700" />
            <div>
              {exemptUnder207 ? (
                <p>
                  <strong>Exempt u/s 207(2):</strong> As a resident senior citizen (60+) with no business or professional income, you are exempt from paying advance tax.
                </p>
              ) : (
                <p>
                  <strong>No Advance Tax Required u/s 208:</strong> Your net tax liability after TDS/TCS ({formatINR(netTaxAfterTds)}) is below the statutory threshold of ₹10,000.
                </p>
              )}
            </div>
          </div>
        )}
      </section>

      {/* Quarterly Table */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-slate-900">
            Official Instalment Schedule ({input.profileName})
          </h2>
          <span className="text-xs font-mono tabular-nums text-slate-500">
            Paid: {formatINR(totalPaid)}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-[13px] border-collapse min-w-[760px]">
            <thead>
              <tr className="border-b border-slate-200 text-xs text-slate-500">
                <th className="py-2.5 pr-3 text-left font-medium">Status</th>
                <th className="py-2.5 px-3 text-left font-medium">Quarter &amp; Due Date</th>
                <th className="py-2.5 px-3 text-right font-medium">Cumulative %</th>
                <th className="py-2.5 px-3 text-right font-medium">Instalment Due</th>
                <th className="py-2.5 px-3 text-right font-medium">Cumulative Due</th>
                <th className="py-2.5 px-3 text-right font-medium">Amount Paid (₹)</th>
                <th className="py-2.5 px-3 text-left font-medium">Paid Date</th>
                <th className="py-2.5 pl-3 text-left font-medium">Challan / Note</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {activeSchedule.map((slot) => {
                const record = mergedPayments.find((p) => p.quarter === slot.quarter)!;
                const cumulativeDue = advanceTaxRequired
                  ? Math.round((netTaxAfterTds * slot.cumulativePct) / 100)
                  : 0;
                const instalmentDue = advanceTaxRequired
                  ? Math.round((netTaxAfterTds * slot.instalmentPct) / 100)
                  : 0;

                return (
                  <tr key={slot.quarter} className={record.paid ? 'bg-teal-50/30' : ''}>
                    <td className="py-3 pr-3">
                      <button
                        type="button"
                        onClick={() =>
                          handleFieldChange(slot.quarter, {
                            paid: !record.paid,
                            paidAmount: !record.paid && record.paidAmount === 0 ? instalmentDue : record.paidAmount,
                            paidDate:
                              !record.paid && !record.paidDate
                                ? new Date().toISOString().slice(0, 10)
                                : record.paidDate,
                          })
                        }
                        className={`flex items-center gap-1.5 text-xs font-medium cursor-pointer ${
                          record.paid ? 'text-teal-700' : 'text-slate-500 hover:text-slate-900'
                        }`}
                      >
                        {record.paid ? (
                          <CheckCircle2 className="w-4 h-4 text-teal-700" />
                        ) : (
                          <Circle className="w-4 h-4 text-slate-300" />
                        )}
                        <span>{record.paid ? 'Paid' : 'Mark Paid'}</span>
                      </button>
                    </td>
                    <td className="py-3 px-3">
                      <div className="font-semibold text-slate-900">
                        {slot.quarter} · {slot.dueDate}
                      </div>
                      <div className="text-[11px] text-slate-500">{slot.label}</div>
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700">
                      {slot.cumulativePct}%
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-800">
                      {formatINR(instalmentDue)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums font-medium text-slate-900">
                      {formatINR(cumulativeDue)}
                    </td>
                    <td className="py-3 px-3 text-right">
                      <input
                        type="number"
                        min={0}
                        max={1_000_000_000}
                        aria-label={`${slot.quarter} amount paid`}
                        value={record.paidAmount === 0 ? '' : record.paidAmount}
                        placeholder="0"
                        onChange={(e) =>
                          handleFieldChange(slot.quarter, {
                            paidAmount: Math.max(0, Number(e.target.value) || 0),
                          })
                        }
                        className="w-28 px-2 py-1 text-right font-mono text-xs border border-slate-200 rounded bg-white text-slate-900"
                      />
                    </td>
                    <td className="py-3 px-3">
                      <input
                        type="date"
                        aria-label={`${slot.quarter} paid date`}
                        value={record.paidDate}
                        onChange={(e) =>
                          handleFieldChange(slot.quarter, { paidDate: e.target.value })
                        }
                        className="px-2 py-1 text-xs border border-slate-200 rounded bg-white text-slate-900"
                      />
                    </td>
                    <td className="py-3 pl-3">
                      <input
                        type="text"
                        maxLength={120}
                        aria-label={`${slot.quarter} challan note`}
                        placeholder="CIN / BSR note"
                        value={record.notes}
                        onChange={(e) =>
                          handleFieldChange(slot.quarter, { notes: e.target.value })
                        }
                        className="w-36 px-2 py-1 text-xs border border-slate-200 rounded bg-white text-slate-900"
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <p className="text-[11px] text-slate-500 pt-2 border-t border-slate-100">
          Shortfalls in advance tax instalments may attract interest under Sections 234B and 234C. Confirm exact challan payments on the Income Tax e-Filing portal.
        </p>
      </section>
    </div>
  );
};
