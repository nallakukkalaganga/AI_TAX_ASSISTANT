import React from 'react';
import { ArrowRight, CheckCircle2, Plus } from 'lucide-react';
import { STATUTORY_CAPS } from '../lib/taxEngine.ts';
import type { OptimizationOpportunity, TaxComparisonResult, TaxProfileInput } from '../lib/taxTypes.ts';
import { formatINR, formatPercent } from '../lib/formatters.ts';

interface OptimizerViewProps {
  input: TaxProfileInput;
  result: TaxComparisonResult;
  onApplyOpportunity: (key: OptimizationOpportunity['applyKey']) => void;
  onNavigate: (view: 'advisor' | 'calculator') => void;
}

export const OptimizerView: React.FC<OptimizerViewProps> = ({
  input,
  result,
  onApplyOpportunity,
  onNavigate,
}) => {
  const basicPlusDa = input.income.basicSalary + input.income.dearnessAllowance;
  const max80CCD2New = Math.round(basicPlusDa * 0.14);

  const capProgressRows = [
    {
      label: 'Sec 80C (EPF, PPF, ELSS, LIC)',
      claimed: result.sec80CAllowed,
      cap: STATUTORY_CAPS.sec80C,
      regime: 'Old Regime',
    },
    {
      label: 'Sec 80CCD(1B) (Self NPS)',
      claimed: Math.min(STATUTORY_CAPS.sec80CCD1B, input.deductions.sec80CCD1B),
      cap: STATUTORY_CAPS.sec80CCD1B,
      regime: 'Old Regime',
    },
    {
      label: 'Sec 80CCD(2) (Employer NPS)',
      claimed: Math.min(max80CCD2New, input.deductions.sec80CCD2),
      cap: max80CCD2New,
      regime: 'Both Regimes',
    },
    {
      label: 'Sec 80D (Self & Family Health)',
      claimed: Math.min(result.sec80DCaps.selfCap, input.deductions.sec80DSelfAndFamily),
      cap: result.sec80DCaps.selfCap,
      regime: 'Old Regime',
    },
    {
      label: 'Sec 80D (Parents Health)',
      claimed: Math.min(result.sec80DCaps.parentsCap, input.deductions.sec80DParents),
      cap: result.sec80DCaps.parentsCap,
      regime: 'Old Regime',
    },
    {
      label: 'Sec 24(b) (Home Loan Interest)',
      claimed: Math.min(STATUTORY_CAPS.sec24bSelfOccupied, input.deductions.selfOccupiedHomeLoanInterest),
      cap: STATUTORY_CAPS.sec24bSelfOccupied,
      regime: 'Old Regime',
    },
  ].filter((r) => r.cap > 0);

  const currentOldDed = result.oldRegime.totalDeductionsAndExemptions;
  const targetOldDed = result.totalDeductionsNeededForOldToBeatNew ?? currentOldDed;
  const breakevenRatio =
    targetOldDed > 0 ? Math.min(100, Math.round((currentOldDed / targetOldDed) * 100)) : 100;

  return (
    <div className="space-y-8">
      {/* Breakeven Threshold Banner */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 lg:p-8 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5 max-w-2xl">
            <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-slate-900">
              Deduction Optimisation &amp; Breakeven Analysis
            </h1>
            <p className="text-sm text-slate-600 leading-relaxed">
              {result.newRegime.totalTax === 0
                ? result.breakevenMode === 'zero_old' && result.breakevenExtraDeductionsForOld !== null
                  ? `Your New Tax Regime liability is already ₹0 after Section 87A rebate. Old Regime would need +${formatINR(
                      result.breakevenExtraDeductionsForOld
                    )} more in deductions to also hit ₹0 tax — focus on wealth-building instead.`
                  : 'Your New Tax Regime liability is already ₹0 after Section 87A rebate. Focus on wealth-building rather than locking cash into Old Regime tax savers.'
                : result.breakevenExtraDeductionsForOld !== null &&
                  result.breakevenExtraDeductionsForOld > 0
                ? `To make the Old Tax Regime match the New Tax Regime, you need ${formatINR(
                    result.breakevenExtraDeductionsForOld
                  )} in additional eligible deductions (total ${formatINR(targetOldDed)}).`
                : 'Your claimed deductions already push the Old Tax Regime ahead of (or equal to) the New Tax Regime. Continue maximising the remaining caps below.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('advisor')}
            className="px-4 py-2.5 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors whitespace-nowrap shrink-0 flex items-center gap-2 cursor-pointer self-start lg:self-auto"
          >
            <span>Generate AI Plan</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        {/* Visual Breakeven Progress */}
        {result.newRegime.totalTax > 0 && targetOldDed > 0 && (
          <div className="pt-4 border-t border-slate-100 space-y-2.5">
            <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs">
              <span className="font-medium text-slate-700">
                Current Old Regime Deductions:{' '}
                <span className="font-mono tabular-nums text-slate-900">
                  {formatINR(currentOldDed)}
                </span>
              </span>
              <span className="text-slate-500">
                Breakeven Target:{' '}
                <span className="font-mono tabular-nums text-slate-900 font-medium">
                  {formatINR(targetOldDed)}
                </span>{' '}
                ({breakevenRatio}%)
              </span>
            </div>
            <div className="h-2.5 w-full bg-slate-100 rounded-full overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  result.recommendedRegime === 'old' ? 'bg-teal-700' : 'bg-slate-800'
                }`}
                style={{ width: `${breakevenRatio}%` }}
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
              <span>New Regime Tax: {formatINR(result.newRegime.totalTax)}</span>
              <span>Old Regime Tax: {formatINR(result.oldRegime.totalTax)}</span>
            </div>
          </div>
        )}
      </section>

      {/* Statutory Cap Utilisation Table */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Statutory Cap Utilisation</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Compare how much of each FY 2025–26 deduction ceiling is currently used.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('calculator')}
            className="text-xs font-medium text-teal-700 hover:text-teal-900 underline underline-offset-2 whitespace-nowrap cursor-pointer"
          >
            Adjust inputs manually
          </button>
        </div>

        <div className="divide-y divide-slate-100">
          {capProgressRows.map((row) => {
            const pct = row.cap > 0 ? Math.min(100, (row.claimed / row.cap) * 100) : 0;
            const remaining = Math.max(0, row.cap - row.claimed);
            return (
              <div key={row.label} className="py-4 space-y-2">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div className="flex flex-wrap items-baseline gap-2">
                    <span className="text-sm font-medium text-slate-900">{row.label}</span>
                    <span className="text-xs text-slate-500">· {row.regime}</span>
                  </div>
                  <div className="text-xs font-mono tabular-nums text-slate-700">
                    {formatINR(row.claimed)}{' '}
                    <span className="text-slate-400">/ {formatINR(row.cap)}</span>{' '}
                    <span className="text-slate-500 ml-1">({formatPercent(pct, 0)})</span>
                  </div>
                </div>
                <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      row.regime === 'Both Regimes'
                        ? 'bg-teal-700'
                        : pct >= 100
                        ? 'bg-teal-600'
                        : 'bg-slate-600'
                    }`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <p className="text-xs text-slate-500">
                  {remaining === 0
                    ? 'Statutory limit fully utilised.'
                    : `${formatINR(remaining)} headroom remaining.`}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Actionable Opportunities Grid */}
      <section className="space-y-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            What-If Tax Saving Opportunities
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Click &ldquo;Apply Cap&rdquo; to simulate maxing out any section and inspect the exact impact on both regimes.
          </p>
        </div>

        {result.opportunities.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-8 text-center space-y-2">
            <CheckCircle2 className="w-8 h-8 text-teal-700 mx-auto" />
            <p className="text-sm font-semibold text-slate-900">
              All tracked deduction caps are fully utilised.
            </p>
            <p className="text-xs text-slate-500">
              Consider checking Sec 80E (education loan), Sec 80G (donations), or reviewing your regime choice with the AI Tax Advisor.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {result.opportunities.map((opp) => (
              <article
                key={opp.id}
                className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                    <span>{opp.section}</span>
                    <span>
                      {opp.regimeApplicability === 'both'
                        ? 'Both Regimes'
                        : 'Old Regime Only'}
                    </span>
                  </div>
                  <h3 className="text-[15px] font-semibold text-slate-900">{opp.title}</h3>
                  <p className="text-xs text-slate-600 leading-relaxed">{opp.actionSummary}</p>
                </div>

                <div className="pt-4 border-t border-slate-100 flex items-end justify-between gap-4">
                  <div className="space-y-1 text-xs">
                    <div className="text-slate-500">
                      Headroom:{' '}
                      <span className="font-mono tabular-nums text-slate-900 font-medium">
                        {formatINR(opp.remainingHeadroom)}
                      </span>
                    </div>
                    <div className="text-teal-700 font-medium">
                      {opp.potentialNewRegimeTaxSaved > 0
                        ? `Saves ${formatINR(opp.potentialNewRegimeTaxSaved)} (New)`
                        : `Est. ${formatINR(opp.potentialOldRegimeTaxSaved)} (Old)`}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onApplyOpportunity(opp.applyKey)}
                    className="px-3 py-1.5 text-xs font-medium text-slate-800 bg-slate-100 hover:bg-teal-700 hover:text-white rounded-md transition-colors flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Apply Cap</span>
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
