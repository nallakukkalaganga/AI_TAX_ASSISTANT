import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowRight, CheckCircle2, Loader2, Send } from 'lucide-react';
import {
  buildIncomeSensitivityCurve,
  FY_LABEL,
  AY_LABEL,
  PRESET_SCENARIOS,
} from '../lib/taxEngine.ts';
import type { TaxComparisonResult, TaxProfileInput } from '../lib/taxTypes.ts';
import { formatINR, formatLakhs, formatPercent } from '../lib/formatters.ts';

interface OverviewViewProps {
  input: TaxProfileInput;
  result: TaxComparisonResult;
  onApplyPreset: (presetInput: TaxProfileInput) => void;
  onApplyParsedUpdate: (partial: Record<string, unknown>, note: string) => void;
  onNavigate: (view: 'calculator' | 'optimizer' | 'advisor' | 'reports' | 'curriculum') => void;
}

const EXAMPLE_NL_QUERIES = [
  'Salary 18 lakh, basic 9L, rent 28k/month in Mumbai, 1.5L in PPF & ELSS, 25k health insurance',
  'CTC 12.6 lakh private sector, staying with parents, no deductions',
  '26 lakh salary, basic 13L, home loan interest 2L, 50k self NPS, 1L employer NPS, senior parents insurance 45k',
];

export const OverviewView: React.FC<OverviewViewProps> = ({
  input,
  result,
  onApplyPreset,
  onApplyParsedUpdate,
  onNavigate,
}) => {
  const [nlQuery, setNlQuery] = useState('');
  const [isParsing, setIsParsing] = useState(false);
  const [parseError, setParseError] = useState<string | null>(null);
  const [parseErrorIsQuota, setParseErrorIsQuota] = useState(false);
  const [parseNotice, setParseNotice] = useState<string | null>(null);
  const [chartMode, setChartMode] = useState<'breakdown' | 'curve'>('breakdown');

  const sensitivityData = useMemo(() => buildIncomeSensitivityCurve(input), [input]);

  const comparisonChartData = [
    {
      metric: 'Taxable Income',
      'New Regime': result.newRegime.taxableIncome,
      'Old Regime': result.oldRegime.taxableIncome,
    },
    {
      metric: 'Base Tax',
      'New Regime': result.newRegime.baseTax,
      'Old Regime': result.oldRegime.baseTax,
    },
    {
      metric: 'Net Tax Payable',
      'New Regime': result.newRegime.totalTax,
      'Old Regime': result.oldRegime.totalTax,
    },
  ];

  const runParseQuery = async (queryText: string) => {
    const trimmed = queryText.trim();
    if (!trimmed) return;
    setIsParsing(true);
    setParseError(null);
    setParseErrorIsQuota(false);
    setParseNotice(null);

    try {
      const response = await fetch('/api/ai/parse-profile', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'TaxSavingAssistant',
        },
        body: JSON.stringify({ query: trimmed }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) {
        const isQuota = response.status === 429 || data?.code === 'AI_QUOTA_EXCEEDED';
        setParseErrorIsQuota(isQuota);
        setParseError(
          (data && typeof data.error === 'string' && data.error) ||
            (isQuota
              ? 'AI service quota has been reached for now. Please try again after the quota resets.'
              : 'Could not parse description.')
        );
        return;
      }
      const note =
        typeof data.summaryNote === 'string'
          ? data.summaryNote
          : 'Updated your income and deduction figures from your description.';
      onApplyParsedUpdate(data, note);
      setParseNotice(note);
      setNlQuery('');
    } catch (err) {
      setParseErrorIsQuota(false);
      setParseError(err instanceof Error ? err.message : 'Unable to reach AI parser.');
    } finally {
      setIsParsing(false);
    }
  };

  const handleParseSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await runParseQuery(nlQuery);
  };

  const winningLabel = result.isTie
    ? 'Both Regimes Tied'
    : result.recommendedRegime === 'new'
    ? 'New Tax Regime'
    : 'Old Tax Regime';

  const losingLabel = result.recommendedRegime === 'new' ? 'Old Tax Regime' : 'New Tax Regime';

  const winningComp =
    result.recommendedRegime === 'new' ? result.newRegime : result.oldRegime;

  return (
    <div className="space-y-8">
      {/* Primary Verdict Section */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 lg:p-8 print-break-avoid">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="space-y-3 max-w-2xl">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span>{FY_LABEL}</span>
              <span aria-hidden="true">·</span>
              <span>{AY_LABEL}</span>
              <span aria-hidden="true">·</span>
              <span>{input.profileName}</span>
            </div>

            <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 leading-tight">
              {result.isTie
                ? 'Both tax regimes yield the same liability.'
                : `${winningLabel} saves you ${formatINR(result.savingsAmount)} this year.`}
            </h1>

            <p className="text-[15px] text-slate-600 leading-relaxed">
              {result.isTie
                ? `Your estimated annual tax is ${formatINR(winningComp.totalTax)} under either option.`
                : result.recommendedRegime === 'new'
                ? result.newRegime.totalTax === 0
                  ? result.breakevenMode === 'zero_old' &&
                    result.breakevenExtraDeductionsForOld !== null &&
                    result.breakevenExtraDeductionsForOld > 0
                    ? `Your New Regime tax is ₹0 via the ₹75,000 standard deduction and Section 87A rebate. Old Regime would need ${formatINR(
                        result.breakevenExtraDeductionsForOld
                      )} more in deductions to also reach ₹0.`
                    : 'With the ₹75,000 standard deduction and Section 87A rebate up to ₹12,00,000 taxable income, your New Regime tax is completely zero.'
                  : result.breakevenExtraDeductionsForOld !== null &&
                    result.breakevenExtraDeductionsForOld > 0
                  ? `You would need ${formatINR(
                      result.breakevenExtraDeductionsForOld
                    )} in additional Old Regime deductions for Old to match New Regime.`
                  : `Switching from ${losingLabel} reduces your annual TDS by roughly ${formatINR(
                      result.savingsAmount / 12
                    )} per month.`
                : `Your eligible exemptions and Chapter VI-A deductions of ${formatINR(
                    result.oldRegime.totalDeductionsAndExemptions
                  )} outweigh the lower New Regime slab rates.`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('optimizer')}
              className="px-4 py-2.5 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-2"
            >
              <span>Optimise Deductions</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('advisor')}
              className="px-4 py-2.5 text-sm font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Ask AI Advisor
            </button>
          </div>
        </div>

        {/* Full-width 4-column KPI strip below hero */}
        <div className="mt-8 pt-6 border-t border-slate-100 grid grid-cols-2 lg:grid-cols-4 gap-6">
          <div>
            <p className="text-xs text-slate-500 mb-1">Gross Total Income</p>
            <p className="text-xl sm:text-2xl font-mono font-semibold tabular-nums text-slate-900">
              {formatINR(result.newRegime.grossTotalIncome)}
            </p>
            <p className="text-xs text-slate-500 mt-1">
              {input.income.isSalaried ? 'Salaried + other heads' : 'Non-salaried income'}
            </p>
          </div>

          <div>
            <p className="text-xs text-slate-500 mb-1">
              New Regime Tax {result.recommendedRegime === 'new' && !result.isTie ? '· Lower' : ''}
            </p>
            <p
              className={`text-xl sm:text-2xl font-mono font-semibold tabular-nums ${
                result.recommendedRegime === 'new' ? 'text-teal-700' : 'text-slate-900'
              }`}
            >
              {formatINR(result.newRegime.totalTax)}
            </p>
            <p className="text-xs text-slate-500 font-mono tabular-nums mt-1">
              {formatPercent(result.newRegime.effectiveTaxRate)} effective rate
            </p>
          </div>

          <div>
            <p className="text-xs text-slate-500 mb-1">
              Old Regime Tax {result.recommendedRegime === 'old' && !result.isTie ? '· Lower' : ''}
            </p>
            <p
              className={`text-xl sm:text-2xl font-mono font-semibold tabular-nums ${
                result.recommendedRegime === 'old' ? 'text-teal-700' : 'text-slate-900'
              }`}
            >
              {formatINR(result.oldRegime.totalTax)}
            </p>
            <p className="text-xs text-slate-500 font-mono tabular-nums mt-1">
              {formatPercent(result.oldRegime.effectiveTaxRate)} effective rate
            </p>
          </div>

          <div>
            <p className="text-xs text-slate-500 mb-1">Est. Monthly TDS (Best)</p>
            <p className="text-xl sm:text-2xl font-mono font-semibold tabular-nums text-slate-900">
              {formatINR(winningComp.monthlyTdsEstimate)}
            </p>
            <p className="text-xs text-slate-500 font-mono tabular-nums mt-1">
              {formatLakhs(winningComp.netTakeHomeAnnual)} post-tax / yr
            </p>
          </div>
        </div>
      </section>

      {/* Preset Scenarios Strip */}
      <section className="space-y-3 no-print">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900">Sample Taxpayer Scenarios</h2>
          <button
            type="button"
            onClick={() => onNavigate('calculator')}
            className="text-xs font-medium text-teal-700 hover:text-teal-900 underline underline-offset-2 whitespace-nowrap cursor-pointer"
          >
            Edit all income &amp; deductions
          </button>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {PRESET_SCENARIOS.map((preset) => {
            const isActive = input.profileName === preset.input.profileName;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => onApplyPreset(preset.input)}
                className={`text-left p-4 rounded-lg border transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-teal-50/60 border-teal-600'
                    : 'bg-white border-slate-200 hover:border-slate-300'
                }`}
              >
                <div className="text-sm font-semibold text-slate-900">{preset.label}</div>
                <div className="text-xs text-slate-500 mt-1 leading-snug">{preset.subtitle}</div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Natural Language Quick Input */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 no-print">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-2 mb-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Quick Natural-Language Entry
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Describe your salary, rent, and investments in plain English to auto-fill the FY 2025–26 calculator.
            </p>
          </div>
          <span className="text-xs text-slate-500 whitespace-nowrap">
            Objective 02 · NLP Extraction
          </span>
        </div>

        <form onSubmit={handleParseSubmit} className="flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            value={nlQuery}
            onChange={(e) => setNlQuery(e.target.value)}
            placeholder="e.g. Salary 18 lakh, basic 9L, rent 30k/month in Mumbai, 1.5L PPF, 25k health insurance"
            className="flex-1 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
          />
          <button
            type="submit"
            disabled={isParsing || !nlQuery.trim()}
            className="px-4 py-2.5 text-sm font-medium text-white bg-slate-900 hover:bg-slate-800 disabled:bg-slate-300 rounded-lg transition-colors whitespace-nowrap shrink-0 flex items-center justify-center gap-2 cursor-pointer"
          >
            {isParsing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            <span>{isParsing ? 'Extracting...' : 'Parse & Apply'}</span>
          </button>
        </form>

        <div className="flex flex-wrap gap-x-4 gap-y-1.5 mt-3">
          <span className="text-xs text-slate-400">Try:</span>
          {EXAMPLE_NL_QUERIES.map((example, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => setNlQuery(example)}
              className="text-xs text-slate-600 hover:text-teal-700 underline underline-offset-2 text-left cursor-pointer"
            >
              {example.length > 52 ? `${example.slice(0, 52)}...` : example}
            </button>
          ))}
        </div>

        {parseNotice && (
          <div className="mt-4 flex items-start gap-2 text-xs text-teal-800 bg-teal-50 border border-teal-200 rounded-lg px-3.5 py-2.5">
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-teal-700" />
            <span>{parseNotice}</span>
          </div>
        )}

        {parseError && (
          <div
            role="alert"
            className={`mt-4 flex flex-wrap items-center justify-between gap-2 text-xs rounded-lg px-3.5 py-2.5 border ${
              parseErrorIsQuota
                ? 'text-amber-900 bg-amber-50 border-amber-200'
                : 'text-red-700 bg-red-50 border-red-200'
            }`}
          >
            <span>{parseError}</span>
            {nlQuery.trim() && (
              <button
                type="button"
                disabled={isParsing}
                onClick={() => void runParseQuery(nlQuery)}
                className={`font-medium underline underline-offset-2 whitespace-nowrap cursor-pointer ${
                  parseErrorIsQuota ? 'text-amber-950 hover:text-amber-800' : 'text-red-800 hover:text-red-950'
                }`}
              >
                Retry
              </button>
            )}
          </div>
        )}
      </section>

      {/* Main Comparison Chart & Breakdown Table */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
        <section className="xl:col-span-7 bg-white border border-slate-200 rounded-xl p-6 flex flex-col">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                {chartMode === 'breakdown'
                  ? 'New vs Old Regime Liability Comparison'
                  : 'Tax Liability by Gross Income Level'}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {chartMode === 'breakdown'
                  ? 'Includes Section 87A rebate, surcharge, marginal relief, and 4% cess.'
                  : 'Holds current deductions constant while scaling salary across income brackets.'}
              </p>
            </div>

            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg shrink-0 self-start sm:self-auto">
              <button
                type="button"
                onClick={() => setChartMode('breakdown')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  chartMode === 'breakdown'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Comparison
              </button>
              <button
                type="button"
                onClick={() => setChartMode('curve')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  chartMode === 'curve'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Income Curve
              </button>
            </div>
          </div>

          <div className="h-[320px] w-full flex-1 min-h-[280px]">
            <ResponsiveContainer width="100%" height="100%">
              {chartMode === 'breakdown' ? (
                <BarChart data={comparisonChartData} margin={{ top: 10, right: 12, left: 0, bottom: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                  <XAxis
                    dataKey="metric"
                    tick={{ fill: '#475569', fontSize: 12 }}
                    axisLine={{ stroke: '#CBD5E1' }}
                    tickLine={false}
                  />
                  <YAxis
                    tickFormatter={(v) => formatLakhs(Number(v))}
                    tick={{ fill: '#64748B', fontSize: 11, fontFamily: 'IBM Plex Mono' }}
                    axisLine={false}
                    tickLine={false}
                    width={68}
                  />
                  <Tooltip
                    formatter={(val) => formatINR(Number(val))}
                    contentStyle={{
                      borderRadius: '8px',
                      border: '1px solid #E2E8F0',
                      boxShadow: '0 4px 12px rgba(15,23,42,0.06)',
                      fontSize: '12px',
                      fontFamily: 'IBM Plex Mono',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }} />
                  <Bar dataKey="New Regime" fill="#0F766E" radius={[4, 4, 0, 0]} maxBarSize={54} />
                  <Bar dataKey="Old Regime" fill="#334155" radius={[4, 4, 0, 0]} maxBarSize={54} />
                </BarChart>
              ) : (
                <LineChart data={sensitivityData} margin={{ top: 10, right: 16, left: 0, bottom: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                  <XAxis
                    type="number"
                    dataKey="income"
                    domain={['dataMin', 'dataMax']}
                    tickFormatter={(v) => formatLakhs(Number(v))}
                    tick={{ fill: '#475569', fontSize: 11, fontFamily: 'IBM Plex Mono' }}
                    axisLine={{ stroke: '#CBD5E1' }}
                    tickLine={false}
                  />
                  <YAxis
                    tickFormatter={(v) => formatLakhs(Number(v))}
                    tick={{ fill: '#64748B', fontSize: 11, fontFamily: 'IBM Plex Mono' }}
                    axisLine={false}
                    tickLine={false}
                    width={68}
                  />
                  <Tooltip
                    formatter={(val) => formatINR(Number(val))}
                    labelFormatter={(label) => `Gross Income: ${formatINR(Number(label))}`}
                    contentStyle={{
                      borderRadius: '8px',
                      border: '1px solid #E2E8F0',
                      boxShadow: '0 4px 12px rgba(15,23,42,0.06)',
                      fontSize: '12px',
                      fontFamily: 'IBM Plex Mono',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }} />
                  <ReferenceLine
                    x={input.income.isSalaried ? 1275000 : 1200000}
                    stroke="#0F766E"
                    strokeDasharray="4 4"
                    label={{
                      value: input.income.isSalaried ? '₹12.75L' : '₹12L',
                      position: 'top',
                      fill: '#0F766E',
                      fontSize: 10,
                    }}
                  />
                  <Line
                    type="monotone"
                    dataKey="newTax"
                    name="New Regime"
                    stroke="#0F766E"
                    strokeWidth={2.5}
                    dot={{ r: 3, fill: '#0F766E' }}
                    activeDot={{ r: 5 }}
                  />
                  <Line
                    type="monotone"
                    dataKey="oldTax"
                    name="Old Regime"
                    stroke="#334155"
                    strokeWidth={2}
                    strokeDasharray="5 4"
                    dot={{ r: 2.5, fill: '#334155' }}
                    activeDot={{ r: 5 }}
                  />
                </LineChart>
              )}
            </ResponsiveContainer>
          </div>
        </section>

        {/* Side-by-Side Regime Ledger */}
        <section className="xl:col-span-5 bg-white border border-slate-200 rounded-xl p-6 flex flex-col">
          <div className="mb-4">
            <h2 className="text-base font-semibold text-slate-900">Computation Summary</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              FY 2025–26 · Statutory rounding applied under Sec 288A &amp; 288B
            </p>
          </div>

          <div className="overflow-x-auto flex-1">
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-xs text-slate-500">
                  <th className="py-2.5 text-left font-medium">Component</th>
                  <th className="py-2.5 text-right font-medium">New</th>
                  <th className="py-2.5 text-right font-medium">Old</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-[13px]">
                <tr>
                  <td className="py-2.5 text-slate-700">Gross Income</td>
                  <td className="py-2.5 text-right font-mono tabular-nums text-slate-900">
                    {formatINR(result.newRegime.grossTotalIncome)}
                  </td>
                  <td className="py-2.5 text-right font-mono tabular-nums text-slate-900">
                    {formatINR(result.oldRegime.grossTotalIncome)}
                  </td>
                </tr>
                <tr>
                  <td className="py-2.5 text-slate-700">Standard Deduction</td>
                  <td className="py-2.5 text-right font-mono tabular-nums text-teal-700">
                    -{formatINR(result.newRegime.standardDeduction)}
                  </td>
                  <td className="py-2.5 text-right font-mono tabular-nums text-teal-700">
                    -{formatINR(result.oldRegime.standardDeduction)}
                  </td>
                </tr>
                <tr>
                  <td className="py-2.5 text-slate-700">Exemptions &amp; Ch VI-A</td>
                  <td className="py-2.5 text-right font-mono tabular-nums text-teal-700">
                    -{formatINR(
                      result.newRegime.totalDeductionsAndExemptions -
                        result.newRegime.standardDeduction
                    )}
                  </td>
                  <td className="py-2.5 text-right font-mono tabular-nums text-teal-700">
                    -{formatINR(
                      result.oldRegime.totalDeductionsAndExemptions -
                        result.oldRegime.standardDeduction
                    )}
                  </td>
                </tr>
                <tr className="bg-slate-50/70">
                  <td className="py-2.5 font-medium text-slate-900">Net Taxable Income</td>
                  <td className="py-2.5 text-right font-mono font-medium tabular-nums text-slate-900">
                    {formatINR(result.newRegime.taxableIncome)}
                  </td>
                  <td className="py-2.5 text-right font-mono font-medium tabular-nums text-slate-900">
                    {formatINR(result.oldRegime.taxableIncome)}
                  </td>
                </tr>
                <tr>
                  <td className="py-2.5 text-slate-700">Slab Tax (Normal Income)</td>
                  <td className="py-2.5 text-right font-mono tabular-nums text-slate-900">
                    {formatINR(result.newRegime.baseTax)}
                  </td>
                  <td className="py-2.5 text-right font-mono tabular-nums text-slate-900">
                    {formatINR(result.oldRegime.baseTax)}
                  </td>
                </tr>
                {(result.newRegime.specialRateTax > 0 || result.oldRegime.specialRateTax > 0) && (
                  <tr>
                    <td className="py-2.5 text-slate-700">Capital Gains Tax (Special Rate)</td>
                    <td className="py-2.5 text-right font-mono tabular-nums text-slate-900">
                      {formatINR(result.newRegime.specialRateTax)}
                    </td>
                    <td className="py-2.5 text-right font-mono tabular-nums text-slate-900">
                      {formatINR(result.oldRegime.specialRateTax)}
                    </td>
                  </tr>
                )}
                {(result.newRegime.rebate87A > 0 || result.oldRegime.rebate87A > 0) && (
                  <tr>
                    <td className="py-2.5 text-slate-700">Rebate u/s 87A</td>
                    <td className="py-2.5 text-right font-mono tabular-nums text-teal-700">
                      -{formatINR(result.newRegime.rebate87A)}
                    </td>
                    <td className="py-2.5 text-right font-mono tabular-nums text-teal-700">
                      -{formatINR(result.oldRegime.rebate87A)}
                    </td>
                  </tr>
                )}
                {result.newRegime.marginalRelief87A > 0 && (
                  <tr>
                    <td className="py-2.5 text-slate-700">Marginal Relief (87A)</td>
                    <td className="py-2.5 text-right font-mono tabular-nums text-teal-700">
                      -{formatINR(result.newRegime.marginalRelief87A)}
                    </td>
                    <td className="py-2.5 text-right font-mono tabular-nums text-slate-400">₹0</td>
                  </tr>
                )}
                {(result.newRegime.surcharge > 0 || result.oldRegime.surcharge > 0) && (
                  <tr>
                    <td className="py-2.5 text-slate-700">Surcharge</td>
                    <td className="py-2.5 text-right font-mono tabular-nums text-slate-900">
                      {formatINR(result.newRegime.surcharge)}
                    </td>
                    <td className="py-2.5 text-right font-mono tabular-nums text-slate-900">
                      {formatINR(result.oldRegime.surcharge)}
                    </td>
                  </tr>
                )}
                <tr>
                  <td className="py-2.5 text-slate-700">Health &amp; Edu Cess (4%)</td>
                  <td className="py-2.5 text-right font-mono tabular-nums text-slate-900">
                    {formatINR(result.newRegime.cess)}
                  </td>
                  <td className="py-2.5 text-right font-mono tabular-nums text-slate-900">
                    {formatINR(result.oldRegime.cess)}
                  </td>
                </tr>
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-slate-900 text-sm font-semibold">
                  <td className="pt-3 pb-1 text-slate-900">Total Tax Payable</td>
                  <td
                    className={`pt-3 pb-1 text-right font-mono tabular-nums ${
                      result.recommendedRegime === 'new' ? 'text-teal-700' : 'text-slate-900'
                    }`}
                  >
                    {formatINR(result.newRegime.totalTax)}
                  </td>
                  <td
                    className={`pt-3 pb-1 text-right font-mono tabular-nums ${
                      result.recommendedRegime === 'old' ? 'text-teal-700' : 'text-slate-900'
                    }`}
                  >
                    {formatINR(result.oldRegime.totalTax)}
                  </td>
                </tr>
                {(result.newRegime.tdsAlreadyPaid > 0 || result.oldRegime.tdsAlreadyPaid > 0) && (
                  <>
                    <tr className="font-normal text-xs text-slate-600">
                      <td className="pt-2 pb-1">Less: TDS / Advance Tax Paid</td>
                      <td className="pt-2 pb-1 text-right font-mono tabular-nums">
                        -{formatINR(result.newRegime.tdsAlreadyPaid)}
                      </td>
                      <td className="pt-2 pb-1 text-right font-mono tabular-nums">
                        -{formatINR(result.oldRegime.tdsAlreadyPaid)}
                      </td>
                    </tr>
                    <tr className="text-xs font-semibold">
                      <td className="pt-1 pb-1 text-slate-800">Net Balance Payable / (Refund)</td>
                      <td
                        className={`pt-1 pb-1 text-right font-mono tabular-nums ${
                          result.newRegime.netBalancePayable < 0
                            ? 'text-teal-700'
                            : 'text-slate-900'
                        }`}
                      >
                        {result.newRegime.netBalancePayable < 0
                          ? `Refund ${formatINR(Math.abs(result.newRegime.netBalancePayable))}`
                          : formatINR(result.newRegime.netBalancePayable)}
                      </td>
                      <td
                        className={`pt-1 pb-1 text-right font-mono tabular-nums ${
                          result.oldRegime.netBalancePayable < 0
                            ? 'text-teal-700'
                            : 'text-slate-900'
                        }`}
                      >
                        {result.oldRegime.netBalancePayable < 0
                          ? `Refund ${formatINR(Math.abs(result.oldRegime.netBalancePayable))}`
                          : formatINR(result.oldRegime.netBalancePayable)}
                      </td>
                    </tr>
                  </>
                )}
              </tfoot>
            </table>
          </div>
        </section>
      </div>

      {/* Reference FY 2025-26 Tax Slabs */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 print-break-avoid">
        <div className="mb-5">
          <h2 className="text-base font-semibold text-slate-900">
            FY 2025–26 Slab Reference &amp; Active Brackets
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Shows how your taxable income distributes across each slab under both regimes.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 mb-3">
              New Tax Regime (Default · Sec 115BAC)
            </h3>
            <table className="w-full text-[13px] border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-xs text-slate-500">
                  <th className="py-2 text-left font-medium">Income Slab</th>
                  <th className="py-2 text-right font-medium">Rate</th>
                  <th className="py-2 text-right font-medium">Your Tax</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {result.newRegime.slabBreakdown.map((row) => (
                  <tr key={row.label} className={row.taxableAmount > 0 ? 'bg-teal-50/40' : ''}>
                    <td className="py-2 text-slate-700">{row.label}</td>
                    <td className="py-2 text-right font-mono tabular-nums text-slate-600">
                      {row.rate === 0 ? 'Nil' : `${row.rate}%`}
                    </td>
                    <td className="py-2 text-right font-mono tabular-nums text-slate-900">
                      {formatINR(row.taxAmount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-slate-900 mb-3">
              Old Tax Regime ({input.ageGroup === 'below60' ? 'Below 60' : input.ageGroup === 'senior' ? 'Senior 60–79' : 'Super Senior 80+'})
            </h3>
            <table className="w-full text-[13px] border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-xs text-slate-500">
                  <th className="py-2 text-left font-medium">Income Slab</th>
                  <th className="py-2 text-right font-medium">Rate</th>
                  <th className="py-2 text-right font-medium">Your Tax</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {result.oldRegime.slabBreakdown.map((row) => (
                  <tr key={row.label} className={row.taxableAmount > 0 ? 'bg-slate-50' : ''}>
                    <td className="py-2 text-slate-700">{row.label}</td>
                    <td className="py-2 text-right font-mono tabular-nums text-slate-600">
                      {row.rate === 0 ? 'Nil' : `${row.rate}%`}
                    </td>
                    <td className="py-2 text-right font-mono tabular-nums text-slate-900">
                      {formatINR(row.taxAmount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </div>
  );
};
