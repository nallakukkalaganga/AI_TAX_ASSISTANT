import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Copy, Download, Plus, Save, Trash2 } from 'lucide-react';
import { computeTaxFromInput, FY_LABEL, STATUTORY_CAPS } from '../lib/taxEngine.ts';
import type { TaxProfileInput } from '../lib/taxTypes.ts';
import { escapeCsvCell, formatINR, formatLakhs } from '../lib/formatters.ts';
import { CurrencyField } from './CurrencyField.tsx';

interface WhatIfScenario {
  id: string;
  label: string;
  input: TaxProfileInput;
}

interface WhatIfViewProps {
  baseInput: TaxProfileInput;
  onSaveScenarioAsPlan: (name: string, notes: string, input: TaxProfileInput) => void;
}

const MAX_SCENARIOS = 5;

function makeScenario(label: string, source: TaxProfileInput): WhatIfScenario {
  return {
    id: `wi-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    label,
    input: structuredClone(source),
  };
}

export const WhatIfView: React.FC<WhatIfViewProps> = ({ baseInput, onSaveScenarioAsPlan }) => {
  const [scenarios, setScenarios] = useState<WhatIfScenario[]>(() => {
    const base = makeScenario('Baseline', baseInput);
    const npsBoost = structuredClone(baseInput);
    npsBoost.deductions.sec80CCD2 = Math.round(
      (npsBoost.income.basicSalary + npsBoost.income.dearnessAllowance) * 0.14
    );
    return [base, makeScenario('With 14% Employer NPS', npsBoost)];
  });

  const [selectedId, setSelectedId] = useState<string>(scenarios[0]?.id ?? '');
  const [feedback, setFeedback] = useState<string | null>(null);

  const computed = useMemo(
    () =>
      scenarios.map((s) => {
        const res = computeTaxFromInput(s.input);
        const bestTax = Math.min(res.newRegime.totalTax, res.oldRegime.totalTax);
        return {
          ...s,
          res,
          bestTax,
          recommended: res.recommendedRegime,
        };
      }),
    [scenarios]
  );

  const baselineBestTax = computed[0]?.bestTax ?? 0;
  const activeScenario = scenarios.find((s) => s.id === selectedId) ?? scenarios[0];

  const chartData = useMemo(
    () =>
      computed.map((item) => ({
        name: item.label.length > 16 ? `${item.label.slice(0, 15)}…` : item.label,
        'New Regime': item.res.newRegime.totalTax,
        'Old Regime': item.res.oldRegime.totalTax,
      })),
    [computed]
  );

  const flash = (msg: string) => {
    setFeedback(msg);
    window.setTimeout(() => setFeedback(null), 2800);
  };

  const handleAdd = () => {
    if (scenarios.length >= MAX_SCENARIOS) return;
    const next = makeScenario(`Scenario ${scenarios.length + 1}`, baseInput);
    setScenarios((prev) => [...prev, next]);
    setSelectedId(next.id);
    flash(`Added "${next.label}" from active profile.`);
  };

  const handleDuplicate = (scenario: WhatIfScenario) => {
    if (scenarios.length >= MAX_SCENARIOS) return;
    const copy = makeScenario(`${scenario.label} (Copy)`, scenario.input);
    setScenarios((prev) => [...prev, copy]);
    setSelectedId(copy.id);
    flash(`Duplicated "${scenario.label}".`);
  };

  const handleDelete = (id: string) => {
    if (scenarios.length <= 1) return;
    setScenarios((prev) => {
      const next = prev.filter((s) => s.id !== id);
      if (selectedId === id && next[0]) setSelectedId(next[0].id);
      return next;
    });
  };

  const updateActive = (updater: (draft: TaxProfileInput) => TaxProfileInput) => {
    if (!activeScenario) return;
    setScenarios((prev) =>
      prev.map((s) => (s.id === activeScenario.id ? { ...s, input: updater(structuredClone(s.input)) } : s))
    );
  };

  const handleRename = (id: string, nextLabel: string) => {
    setScenarios((prev) => prev.map((s) => (s.id === id ? { ...s, label: nextLabel } : s)));
  };

  const handleExportCsv = () => {
    const header = ['Metric', ...computed.map((c) => c.label)];
    const rows: Array<Array<string | number>> = [
      header,
      ['Gross Income (New)', ...computed.map((c) => c.res.newRegime.grossTotalIncome)],
      ['Exemptions & Deductions (New)', ...computed.map((c) => c.res.newRegime.totalDeductionsAndExemptions)],
      ['Exemptions & Deductions (Old)', ...computed.map((c) => c.res.oldRegime.totalDeductionsAndExemptions)],
      ['Taxable Income (New)', ...computed.map((c) => c.res.newRegime.taxableIncome)],
      ['Taxable Income (Old)', ...computed.map((c) => c.res.oldRegime.taxableIncome)],
      ['New Regime Tax', ...computed.map((c) => c.res.newRegime.totalTax)],
      ['Old Regime Tax', ...computed.map((c) => c.res.oldRegime.totalTax)],
      ['Recommended Regime', ...computed.map((c) => (c.recommended === 'new' ? 'New' : 'Old'))],
      ['Final Optimal Tax', ...computed.map((c) => c.bestTax)],
      ['Delta vs Baseline', ...computed.map((c) => c.bestTax - baselineBestTax)],
    ];
    const csv = rows.map((r) => r.map(escapeCsvCell).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `what-if-scenarios-${FY_LABEL.replace(/[^a-zA-Z0-9]+/g, '-')}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const total80C = activeScenario
    ? activeScenario.input.deductions.sec80CEpf +
      activeScenario.input.deductions.sec80CPpf +
      activeScenario.input.deductions.sec80CElss +
      activeScenario.input.deductions.sec80CLicAndTerm +
      activeScenario.input.deductions.sec80CHomeLoanPrincipal +
      activeScenario.input.deductions.sec80COther
    : 0;

  return (
    <div className="space-y-6">
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-slate-900">
              What-If Tax Simulator
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Compare up to {MAX_SCENARIOS} hypothetical FY 2025–26 scenarios without modifying your active profile. All numbers use the verified tax engine.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleExportCsv}
              className="px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export CSV</span>
            </button>
            <button
              type="button"
              onClick={handleAdd}
              disabled={scenarios.length >= MAX_SCENARIOS}
              className="px-3.5 py-2 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 disabled:bg-slate-300 rounded-lg flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New Scenario ({scenarios.length}/{MAX_SCENARIOS})</span>
            </button>
          </div>
        </div>

        {feedback && <p className="text-xs text-teal-700 font-medium">{feedback}</p>}

        {/* Scenario Selector Tabs */}
        <div className="flex flex-wrap gap-2 pt-1 border-t border-slate-100">
          {scenarios.map((sc, idx) => {
            const isSelected = sc.id === activeScenario?.id;
            return (
              <button
                key={sc.id}
                type="button"
                onClick={() => setSelectedId(sc.id)}
                className={`px-3 py-2 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap cursor-pointer ${
                  isSelected
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-white'
                }`}
              >
                {idx === 0 ? '★ ' : ''}
                {sc.label || `Scenario ${idx + 1}`}
              </button>
            );
          })}
        </div>
      </section>

      {/* Scenario Editor */}
      {activeScenario && (
        <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2 flex-1 min-w-0">
              <label htmlFor="wi-name" className="text-xs font-medium text-slate-500 whitespace-nowrap">
                Scenario Name
              </label>
              <input
                id="wi-name"
                type="text"
                maxLength={60}
                value={activeScenario.label}
                onChange={(e) => handleRename(activeScenario.id, e.target.value)}
                className="flex-1 max-w-xs px-2.5 py-1.5 text-sm font-semibold text-slate-900 border border-slate-200 rounded-md focus:outline-none focus:border-teal-600"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  onSaveScenarioAsPlan(
                    activeScenario.label.trim() || 'What-If Scenario',
                    'Saved from What-If Simulator',
                    activeScenario.input
                  );
                  flash(`Saved "${activeScenario.label}" to Saved Plans.`);
                }}
                className="px-2.5 py-1.5 text-xs font-medium text-teal-800 bg-teal-50 border border-teal-200 hover:bg-teal-100 rounded-md flex items-center gap-1 whitespace-nowrap cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Save Plan</span>
              </button>
              <button
                type="button"
                disabled={scenarios.length >= MAX_SCENARIOS}
                onClick={() => handleDuplicate(activeScenario)}
                className="px-2.5 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 hover:bg-slate-50 disabled:opacity-40 rounded-md flex items-center gap-1 whitespace-nowrap cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>Duplicate</span>
              </button>
              {scenarios.length > 1 && (
                <button
                  type="button"
                  onClick={() => handleDelete(activeScenario.id)}
                  className="px-2.5 py-1.5 text-xs font-medium text-rose-700 border border-rose-200 hover:bg-rose-50 rounded-md flex items-center gap-1 whitespace-nowrap cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete</span>
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <CurrencyField
              id="wi-basic"
              label="Basic Salary"
              value={activeScenario.input.income.basicSalary}
              onChange={(v) => updateActive((d) => ({ ...d, income: { ...d.income, basicSalary: v } }))}
            />
            <CurrencyField
              id="wi-special"
              label="Special Allowance & Bonus"
              value={activeScenario.input.income.specialAllowanceAndBonus}
              onChange={(v) =>
                updateActive((d) => ({ ...d, income: { ...d.income, specialAllowanceAndBonus: v } }))
              }
            />
            <CurrencyField
              id="wi-hra"
              label="HRA Received"
              value={activeScenario.input.income.hraReceived}
              onChange={(v) => updateActive((d) => ({ ...d, income: { ...d.income, hraReceived: v } }))}
            />
            <CurrencyField
              id="wi-rent"
              label="Annual Rent Paid"
              value={activeScenario.input.deductions.rentPaidAnnual}
              onChange={(v) =>
                updateActive((d) => ({ ...d, deductions: { ...d.deductions, rentPaidAnnual: v } }))
              }
            />
            <CurrencyField
              id="wi-other-income"
              label="Other Income (FD / Misc)"
              value={activeScenario.input.income.fdAndOtherInterest + activeScenario.input.income.otherIncome}
              onChange={(v) =>
                updateActive((d) => ({
                  ...d,
                  income: { ...d.income, fdAndOtherInterest: v, otherIncome: 0 },
                }))
              }
            />
            <CurrencyField
              id="wi-cg-ltcg"
              label="LTCG Equity u/s 112A"
              value={activeScenario.input.income.capitalGains?.ltcg112A ?? 0}
              onChange={(v) =>
                updateActive((d) => ({
                  ...d,
                  income: {
                    ...d.income,
                    capitalGains: {
                      stcg111A: d.income.capitalGains?.stcg111A ?? 0,
                      ltcg112A: v,
                      ltcg112: d.income.capitalGains?.ltcg112 ?? 0,
                      stcgOther: d.income.capitalGains?.stcgOther ?? 0,
                    },
                  },
                }))
              }
            />
            <CurrencyField
              id="wi-cg-stcg"
              label="STCG Equity u/s 111A"
              value={activeScenario.input.income.capitalGains?.stcg111A ?? 0}
              onChange={(v) =>
                updateActive((d) => ({
                  ...d,
                  income: {
                    ...d.income,
                    capitalGains: {
                      stcg111A: v,
                      ltcg112A: d.income.capitalGains?.ltcg112A ?? 0,
                      ltcg112: d.income.capitalGains?.ltcg112 ?? 0,
                      stcgOther: d.income.capitalGains?.stcgOther ?? 0,
                    },
                  },
                }))
              }
            />
            <CurrencyField
              id="wi-80c"
              label="Sec 80C Total"
              value={total80C}
              cap={STATUTORY_CAPS.sec80C}
              onApplyCap={() =>
                updateActive((d) => ({
                  ...d,
                  deductions: {
                    ...d.deductions,
                    sec80CEpf: 0,
                    sec80CPpf: 0,
                    sec80CElss: 0,
                    sec80CLicAndTerm: 0,
                    sec80CHomeLoanPrincipal: 0,
                    sec80COther: STATUTORY_CAPS.sec80C,
                  },
                }))
              }
              onChange={(v) =>
                updateActive((d) => ({
                  ...d,
                  deductions: {
                    ...d.deductions,
                    sec80CEpf: 0,
                    sec80CPpf: 0,
                    sec80CElss: 0,
                    sec80CLicAndTerm: 0,
                    sec80CHomeLoanPrincipal: 0,
                    sec80COther: v,
                  },
                }))
              }
            />
            <CurrencyField
              id="wi-80ccd2"
              label="Employer NPS 80CCD(2)"
              value={activeScenario.input.deductions.sec80CCD2}
              hint="Deductible in BOTH regimes"
              onChange={(v) =>
                updateActive((d) => ({ ...d, deductions: { ...d.deductions, sec80CCD2: v } }))
              }
            />
            <CurrencyField
              id="wi-80ccd1b"
              label="Self NPS 80CCD(1B)"
              value={activeScenario.input.deductions.sec80CCD1B}
              cap={STATUTORY_CAPS.sec80CCD1B}
              onChange={(v) =>
                updateActive((d) => ({ ...d, deductions: { ...d.deductions, sec80CCD1B: v } }))
              }
            />
            <CurrencyField
              id="wi-24b"
              label="Home Loan Int u/s 24(b)"
              value={activeScenario.input.deductions.selfOccupiedHomeLoanInterest}
              cap={STATUTORY_CAPS.sec24bSelfOccupied}
              onChange={(v) =>
                updateActive((d) => ({
                  ...d,
                  deductions: { ...d.deductions, selfOccupiedHomeLoanInterest: v },
                }))
              }
            />
            <CurrencyField
              id="wi-80d"
              label="Health Ins 80D (Self+Family)"
              value={activeScenario.input.deductions.sec80DSelfAndFamily}
              onChange={(v) =>
                updateActive((d) => ({
                  ...d,
                  deductions: { ...d.deductions, sec80DSelfAndFamily: v },
                }))
              }
            />
          </div>
        </section>
      )}

      {/* Side-by-Side Comparison Matrix */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <h2 className="text-base font-semibold text-slate-900">Side-by-Side Comparison Matrix</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-[13px] border-collapse min-w-[680px]">
            <thead>
              <tr className="border-b border-slate-200 text-xs text-slate-500">
                <th className="py-2.5 pr-4 text-left font-medium">Metric</th>
                {computed.map((c, idx) => (
                  <th key={c.id} className="py-2.5 px-3 text-right font-semibold text-slate-800">
                    {idx === 0 ? `${c.label} (Base)` : c.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              <tr>
                <td className="py-2.5 pr-4 text-slate-600">Gross Income (New)</td>
                {computed.map((c) => (
                  <td key={c.id} className="py-2.5 px-3 text-right font-mono tabular-nums">
                    {formatINR(c.res.newRegime.grossTotalIncome)}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="py-2.5 pr-4 text-slate-600">Deductions &amp; Exemptions (New / Old)</td>
                {computed.map((c) => (
                  <td key={c.id} className="py-2.5 px-3 text-right font-mono tabular-nums text-xs text-slate-700">
                    {formatLakhs(c.res.newRegime.totalDeductionsAndExemptions)} /{' '}
                    {formatLakhs(c.res.oldRegime.totalDeductionsAndExemptions)}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="py-2.5 pr-4 text-slate-600">Taxable Income (New / Old)</td>
                {computed.map((c) => (
                  <td key={c.id} className="py-2.5 px-3 text-right font-mono tabular-nums text-xs text-slate-700">
                    {formatLakhs(c.res.newRegime.taxableIncome)} /{' '}
                    {formatLakhs(c.res.oldRegime.taxableIncome)}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="py-2.5 pr-4 text-slate-600">New Regime Tax</td>
                {computed.map((c) => (
                  <td
                    key={c.id}
                    className={`py-2.5 px-3 text-right font-mono tabular-nums ${
                      c.recommended === 'new' ? 'font-semibold text-teal-700' : 'text-slate-800'
                    }`}
                  >
                    {formatINR(c.res.newRegime.totalTax)}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="py-2.5 pr-4 text-slate-600">Old Regime Tax</td>
                {computed.map((c) => (
                  <td
                    key={c.id}
                    className={`py-2.5 px-3 text-right font-mono tabular-nums ${
                      c.recommended === 'old' ? 'font-semibold text-teal-700' : 'text-slate-800'
                    }`}
                  >
                    {formatINR(c.res.oldRegime.totalTax)}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="py-2.5 pr-4 text-slate-600">Recommended Regime</td>
                {computed.map((c) => (
                  <td key={c.id} className="py-2.5 px-3 text-right font-medium text-teal-800">
                    {c.res.isTie ? 'Tie' : c.recommended === 'new' ? 'New Regime' : 'Old Regime'}
                  </td>
                ))}
              </tr>
              <tr className="border-t border-slate-300 font-semibold">
                <td className="py-3 pr-4 text-slate-900">Final Optimal Tax</td>
                {computed.map((c) => (
                  <td key={c.id} className="py-3 px-3 text-right font-mono tabular-nums text-slate-900">
                    {formatINR(c.bestTax)}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="py-2.5 pr-4 text-slate-600">Delta vs Baseline</td>
                {computed.map((c, idx) => {
                  const delta = c.bestTax - baselineBestTax;
                  return (
                    <td
                      key={c.id}
                      className={`py-2.5 px-3 text-right font-mono tabular-nums font-medium ${
                        idx === 0
                          ? 'text-slate-400'
                          : delta < 0
                          ? 'text-teal-700'
                          : delta > 0
                          ? 'text-rose-700'
                          : 'text-slate-500'
                      }`}
                    >
                      {idx === 0 ? '—' : delta === 0 ? '₹0' : delta < 0 ? `Save ${formatINR(Math.abs(delta))}` : `+${formatINR(delta)}`}
                    </td>
                  );
                })}
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      {/* Visual Comparison Chart */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <h2 className="text-base font-semibold text-slate-900">Tax Liability Comparison Chart</h2>
        <div className="h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 8, right: 16, left: 8, bottom: 8 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
              <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#475569' }} />
              <YAxis
                tickFormatter={(v) => formatLakhs(Number(v))}
                tick={{ fontSize: 11, fill: '#64748B' }}
              />
              <Tooltip formatter={(value) => formatINR(Number(value))} />
              <Legend wrapperStyle={{ fontSize: '12px' }} />
              <Bar dataKey="New Regime" fill="#0F766E" radius={[4, 4, 0, 0]} />
              <Bar dataKey="Old Regime" fill="#334155" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>
    </div>
  );
};
