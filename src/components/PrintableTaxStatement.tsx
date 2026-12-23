import React from 'react';
import type { TaxComparisonResult, TaxProfileInput } from '../lib/taxTypes.ts';
import { formatINR } from '../lib/formatters.ts';
import { AY_LABEL, FY_LABEL } from '../lib/taxEngine.ts';

interface PrintableTaxStatementProps {
  input: TaxProfileInput;
  result: TaxComparisonResult;
}

const AGE_LABELS: Record<TaxProfileInput['ageGroup'], string> = {
  below60: 'Below 60 Years',
  senior: 'Senior Citizen (60–79)',
  superSenior: 'Super Senior (80+)',
};

export const PrintableTaxStatement: React.FC<PrintableTaxStatementProps> = ({
  input,
  result,
}) => {
  const newComp = result.newRegime;
  const oldComp = result.oldRegime;
  const generatedOn = new Date().toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  const winningName = result.isTie
    ? 'Both Regimes Equal'
    : result.recommendedRegime === 'new'
    ? 'New Tax Regime (Sec 115BAC)'
    : 'Old Tax Regime';

  return (
    <article className="hidden print-only bg-white text-slate-900 font-sans text-[11px] leading-normal">
      {/* Document Header */}
      <header className="flex items-start justify-between border-b-2 border-slate-900 pb-3 mb-4">
        <div>
          <h1 className="text-lg font-bold tracking-tight text-slate-900">
            Tax Saving Assistant — Income Tax Statement
          </h1>
          <p className="text-[11px] text-slate-600 mt-0.5">
            {FY_LABEL} ({AY_LABEL}) · Comparative Tax Computation Report
          </p>
        </div>
        <div className="text-right text-[10px] text-slate-600">
          <div className="font-semibold text-slate-900">{input.profileName}</div>
          <div>Generated on {generatedOn}</div>
        </div>
      </header>

      {/* Profile Metadata Grid */}
      <section className="grid grid-cols-4 gap-3 border border-slate-300 rounded p-2.5 mb-4 text-[10px]">
        <div>
          <div className="text-slate-500">Taxpayer Category</div>
          <div className="font-semibold text-slate-900">{AGE_LABELS[input.ageGroup]}</div>
        </div>
        <div>
          <div className="text-slate-500">Residency Status</div>
          <div className="font-semibold text-slate-900">
            {input.residency === 'resident' ? 'Resident Individual' : 'Non-Resident (NRI)'}
          </div>
        </div>
        <div>
          <div className="text-slate-500">Employment</div>
          <div className="font-semibold text-slate-900">
            {input.income.isSalaried
              ? `Salaried (${input.employerType === 'government' ? 'Govt' : 'Private'})`
              : 'Non-Salaried'}
          </div>
        </div>
        <div>
          <div className="text-slate-500">Recommended Regime</div>
          <div className="font-semibold text-teal-800">{winningName}</div>
        </div>
      </section>

      {/* Executive Verdict Box */}
      <section className="border border-teal-700 bg-teal-50/50 rounded p-3 mb-4 flex items-center justify-between">
        <div>
          <div className="text-[10px] text-teal-800 uppercase tracking-wide font-semibold">
            Final Recommendation
          </div>
          <div className="text-sm font-bold text-slate-900 mt-0.5">
            {result.isTie
              ? `Both regimes result in ${formatINR(newComp.totalTax)} annual tax.`
              : `${winningName} saves ${formatINR(result.savingsAmount)} annually.`}
          </div>
        </div>
        <div className="text-right font-mono tabular-nums">
          <div className="text-[10px] text-slate-600">Optimal Annual Tax</div>
          <div className="text-base font-bold text-teal-800">
            {formatINR(result.recommendedRegime === 'new' ? newComp.totalTax : oldComp.totalTax)}
          </div>
        </div>
      </section>

      {/* Income Summary */}
      <section className="mb-4 print-break-avoid">
        <h2 className="text-xs font-bold uppercase tracking-wide text-slate-800 border-b border-slate-300 pb-1 mb-2">
          1. Income Summary
        </h2>
        <table className="w-full border-collapse text-[10.5px]">
          <thead>
            <tr className="border-b border-slate-200 text-slate-600">
              <th className="py-1 text-left font-semibold">Income Head</th>
              <th className="py-1 text-right font-semibold">New Regime</th>
              <th className="py-1 text-right font-semibold">Old Regime</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            <tr>
              <td className="py-1">Gross Salary (Basic + DA + HRA + Allowances)</td>
              <td className="py-1 text-right font-mono tabular-nums">{formatINR(newComp.salaryIncome)}</td>
              <td className="py-1 text-right font-mono tabular-nums">{formatINR(oldComp.salaryIncome)}</td>
            </tr>
            <tr>
              <td className="py-1">Income from Other Sources (Interest, Pension, Other)</td>
              <td className="py-1 text-right font-mono tabular-nums">{formatINR(newComp.otherSourcesIncome)}</td>
              <td className="py-1 text-right font-mono tabular-nums">{formatINR(oldComp.otherSourcesIncome)}</td>
            </tr>
            <tr>
              <td className="py-1">House Property Income / (Set-Off Loss)</td>
              <td className="py-1 text-right font-mono tabular-nums">{formatINR(newComp.housePropertyNet)}</td>
              <td className="py-1 text-right font-mono tabular-nums">{formatINR(oldComp.housePropertyNet)}</td>
            </tr>
            {newComp.capitalGainsGross > 0 && (
              <tr>
                <td className="py-1">Capital Gains (Gross — 111A / 112A / 112 / Other)</td>
                <td className="py-1 text-right font-mono tabular-nums">{formatINR(newComp.capitalGainsGross)}</td>
                <td className="py-1 text-right font-mono tabular-nums">{formatINR(oldComp.capitalGainsGross)}</td>
              </tr>
            )}
            <tr className="border-t border-slate-400 font-semibold">
              <td className="py-1.5">Gross Total Income</td>
              <td className="py-1.5 text-right font-mono tabular-nums">{formatINR(newComp.grossTotalIncome)}</td>
              <td className="py-1.5 text-right font-mono tabular-nums">{formatINR(oldComp.grossTotalIncome)}</td>
            </tr>
          </tbody>
        </table>
      </section>

      {/* Deduction & Exemption Breakdown */}
      <section className="mb-4 print-break-avoid">
        <h2 className="text-xs font-bold uppercase tracking-wide text-slate-800 border-b border-slate-300 pb-1 mb-2">
          2. Deductions &amp; Exemptions Allowed (Old Regime vs New Regime)
        </h2>
        <table className="w-full border-collapse text-[10px]">
          <thead>
            <tr className="border-b border-slate-200 text-slate-600">
              <th className="py-1 text-left font-semibold">Section</th>
              <th className="py-1 text-left font-semibold">Description</th>
              <th className="py-1 text-right font-semibold">Claimed</th>
              <th className="py-1 text-right font-semibold">Allowed (Old)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {oldComp.deductionBreakdown
              .filter((row) => row.claimed > 0 || row.allowed > 0)
              .map((row, idx) => (
                <tr key={`${row.section}-${idx}`}>
                  <td className="py-1 font-medium text-slate-800">{row.section}</td>
                  <td className="py-1 text-slate-700">{row.label}</td>
                  <td className="py-1 text-right font-mono tabular-nums">{formatINR(row.claimed)}</td>
                  <td className="py-1 text-right font-mono tabular-nums font-medium">{formatINR(row.allowed)}</td>
                </tr>
              ))}
            <tr className="border-t border-slate-400 font-semibold">
              <td className="py-1.5" colSpan={2}>Total Deductions &amp; Exemptions</td>
              <td className="py-1.5 text-right font-mono tabular-nums">
                New: {formatINR(newComp.totalDeductionsAndExemptions)}
              </td>
              <td className="py-1.5 text-right font-mono tabular-nums">
                {formatINR(oldComp.totalDeductionsAndExemptions)}
              </td>
            </tr>
          </tbody>
        </table>
      </section>

      {/* Final Regime Comparison & Tax Liability */}
      <section className="mb-4 print-break-avoid">
        <h2 className="text-xs font-bold uppercase tracking-wide text-slate-800 border-b border-slate-300 pb-1 mb-2">
          3. Tax Calculation Breakdown &amp; Regime Comparison
        </h2>
        <table className="w-full border-collapse text-[10.5px]">
          <thead>
            <tr className="border-b border-slate-200 text-slate-600">
              <th className="py-1 text-left font-semibold">Computation Line</th>
              <th className="py-1 text-right font-semibold">New Regime</th>
              <th className="py-1 text-right font-semibold">Old Regime</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            <tr>
              <td className="py-1">Net Taxable Income (rounded u/s 288A)</td>
              <td className="py-1 text-right font-mono tabular-nums">{formatINR(newComp.taxableIncome)}</td>
              <td className="py-1 text-right font-mono tabular-nums">{formatINR(oldComp.taxableIncome)}</td>
            </tr>
            <tr>
              <td className="py-1">Slab Tax on Normal Income</td>
              <td className="py-1 text-right font-mono tabular-nums">{formatINR(newComp.baseTax)}</td>
              <td className="py-1 text-right font-mono tabular-nums">{formatINR(oldComp.baseTax)}</td>
            </tr>
            {(newComp.specialRateTax > 0 || oldComp.specialRateTax > 0) && (
              <tr>
                <td className="py-1">Special-Rate Capital Gains Tax (111A / 112A / 112)</td>
                <td className="py-1 text-right font-mono tabular-nums">{formatINR(newComp.specialRateTax)}</td>
                <td className="py-1 text-right font-mono tabular-nums">{formatINR(oldComp.specialRateTax)}</td>
              </tr>
            )}
            <tr>
              <td className="py-1">Less: Rebate u/s 87A</td>
              <td className="py-1 text-right font-mono tabular-nums">-{formatINR(newComp.rebate87A)}</td>
              <td className="py-1 text-right font-mono tabular-nums">-{formatINR(oldComp.rebate87A)}</td>
            </tr>
            {newComp.marginalRelief87A > 0 && (
              <tr>
                <td className="py-1">Less: Marginal Relief u/s 87A</td>
                <td className="py-1 text-right font-mono tabular-nums">-{formatINR(newComp.marginalRelief87A)}</td>
                <td className="py-1 text-right font-mono tabular-nums">₹0</td>
              </tr>
            )}
            <tr>
              <td className="py-1">Surcharge</td>
              <td className="py-1 text-right font-mono tabular-nums">{formatINR(newComp.surcharge)}</td>
              <td className="py-1 text-right font-mono tabular-nums">{formatINR(oldComp.surcharge)}</td>
            </tr>
            <tr>
              <td className="py-1">Health &amp; Education Cess (4%)</td>
              <td className="py-1 text-right font-mono tabular-nums">{formatINR(newComp.cess)}</td>
              <td className="py-1 text-right font-mono tabular-nums">{formatINR(oldComp.cess)}</td>
            </tr>
            <tr className="border-t-2 border-slate-900 font-bold text-[11px]">
              <td className="py-1.5">Total Tax Liability (rounded u/s 288B)</td>
              <td className="py-1.5 text-right font-mono tabular-nums">{formatINR(newComp.totalTax)}</td>
              <td className="py-1.5 text-right font-mono tabular-nums">{formatINR(oldComp.totalTax)}</td>
            </tr>
            {(newComp.tdsAlreadyPaid > 0 || oldComp.tdsAlreadyPaid > 0) && (
              <>
                <tr>
                  <td className="py-1">Less: TDS / Advance Tax Already Paid</td>
                  <td className="py-1 text-right font-mono tabular-nums">-{formatINR(newComp.tdsAlreadyPaid)}</td>
                  <td className="py-1 text-right font-mono tabular-nums">-{formatINR(oldComp.tdsAlreadyPaid)}</td>
                </tr>
                <tr className="font-semibold">
                  <td className="py-1">Net Balance Payable / (Refund)</td>
                  <td className="py-1 text-right font-mono tabular-nums">
                    {newComp.netBalancePayable < 0
                      ? `Refund ${formatINR(Math.abs(newComp.netBalancePayable))}`
                      : formatINR(newComp.netBalancePayable)}
                  </td>
                  <td className="py-1 text-right font-mono tabular-nums">
                    {oldComp.netBalancePayable < 0
                      ? `Refund ${formatINR(Math.abs(oldComp.netBalancePayable))}`
                      : formatINR(oldComp.netBalancePayable)}
                  </td>
                </tr>
              </>
            )}
            <tr className="text-[9.5px] text-slate-600">
              <td className="pt-1">Effective Tax Rate / Est. Monthly TDS</td>
              <td className="pt-1 text-right font-mono tabular-nums">
                {newComp.effectiveTaxRate.toFixed(2)}% · {formatINR(newComp.monthlyTdsEstimate)}/mo
              </td>
              <td className="pt-1 text-right font-mono tabular-nums">
                {oldComp.effectiveTaxRate.toFixed(2)}% · {formatINR(oldComp.monthlyTdsEstimate)}/mo
              </td>
            </tr>
          </tbody>
        </table>
      </section>

      {/* Disclaimers */}
      <footer className="border-t border-slate-300 pt-2.5 mt-4 text-[9px] text-slate-500 leading-relaxed">
        <p className="font-semibold text-slate-700 mb-0.5">Important Disclaimer</p>
        <p>
          This statement is an educational estimate based on FY 2025–26 (AY 2026–27) Indian Income
          Tax slab rates, standard deductions, Section 87A rebate rules, and statutory limits as
          entered by the user. It does not constitute official tax filing advice. Verify Form 16,
          AIS/TIS, capital gains statements, and regime eligibility with a practicing Chartered
          Accountant prior to filing your Income Tax Return.
        </p>
      </footer>
    </article>
  );
};
