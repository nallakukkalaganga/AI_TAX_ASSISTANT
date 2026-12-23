import React, { useEffect, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, Download, FileJson, FolderOpen, Printer, Save, Trash2, Upload } from 'lucide-react';
import type { SavedTaxPlan, TaxComparisonResult, TaxProfileInput } from '../lib/taxTypes.ts';
import { escapeCsvCell, formatINR } from '../lib/formatters.ts';
import { AY_LABEL, FY_LABEL } from '../lib/taxEngine.ts';
import { dataApi } from '../lib/apiClient.ts';

interface ReportsViewProps {
  input: TaxProfileInput;
  result: TaxComparisonResult;
  savedPlans: SavedTaxPlan[];
  isAuthenticated?: boolean;
  onSavePlan: (name: string, notes: string) => void;
  onLoadPlan: (plan: SavedTaxPlan) => void;
  onDeletePlan: (id: string) => void;
  onBackupRestored?: () => void;
}

export const ReportsView: React.FC<ReportsViewProps> = ({
  input,
  result,
  savedPlans,
  isAuthenticated = false,
  onSavePlan,
  onLoadPlan,
  onDeletePlan,
  onBackupRestored,
}) => {
  const defaultName = `${input.profileName} (${FY_LABEL})`;
  const [planName, setPlanName] = useState(defaultName);
  const [nameEdited, setNameEdited] = useState(false);
  const [planNotes, setPlanNotes] = useState('');
  const [saveFeedback, setSaveFeedback] = useState<string | null>(null);

  // Full-account JSON backup & restore state
  const backupFileRef = useRef<HTMLInputElement>(null);
  const [backupBusy, setBackupBusy] = useState(false);
  const [backupNotice, setBackupNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [pendingBackup, setPendingBackup] = useState<Record<string, unknown> | null>(null);
  const [restoreMode, setRestoreMode] = useState<'merge' | 'replace'>('merge');
  const [confirmReplace, setConfirmReplace] = useState(false);

  // Synchronise planName whenever the active profile name changes (unless manually customized)
  useEffect(() => {
    if (!nameEdited) {
      setPlanName(`${input.profileName} (${FY_LABEL})`);
    }
  }, [input.profileName, nameEdited]);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedName = planName.trim() || `${input.profileName} Snapshot`;
    onSavePlan(cleanedName, planNotes.trim());
    setPlanNotes('');
    setNameEdited(false);
    setSaveFeedback(
      isAuthenticated
        ? `Saved "${cleanedName}" to your SQLite account.`
        : `Saved "${cleanedName}" locally in your browser.`
    );
    window.setTimeout(() => setSaveFeedback(null), 3500);
  };

  const handleExportCsv = () => {
    const rows: Array<Array<string | number>> = [
      ['Metric', 'New Regime (FY 2025-26)', 'Old Regime (FY 2025-26)'],
      ['Profile Name', input.profileName, input.profileName],
      ['Financial Year', `${FY_LABEL} (${AY_LABEL})`, `${FY_LABEL} (${AY_LABEL})`],
      ['Gross Total Income', result.newRegime.grossTotalIncome, result.oldRegime.grossTotalIncome],
      ['Standard Deduction', result.newRegime.standardDeduction, result.oldRegime.standardDeduction],
      ['HRA Exemption', 0, result.oldRegime.hraExemption],
      [
        'Total Deductions & Exemptions',
        result.newRegime.totalDeductionsAndExemptions,
        result.oldRegime.totalDeductionsAndExemptions,
      ],
      ['Net Taxable Income', result.newRegime.taxableIncome, result.oldRegime.taxableIncome],
      ['Base Slab Tax', result.newRegime.baseTax, result.oldRegime.baseTax],
      ['Special-Rate Capital Gains Tax', result.newRegime.specialRateTax, result.oldRegime.specialRateTax],
      ['Rebate u/s 87A', result.newRegime.rebate87A, result.oldRegime.rebate87A],
      [
        'Marginal Relief u/s 87A',
        result.newRegime.marginalRelief87A,
        result.oldRegime.marginalRelief87A,
      ],
      ['Surcharge', result.newRegime.surcharge, result.oldRegime.surcharge],
      ['Health & Education Cess (4%)', result.newRegime.cess, result.oldRegime.cess],
      ['Total Tax Payable', result.newRegime.totalTax, result.oldRegime.totalTax],
      ['TDS / Advance Tax Paid', result.newRegime.tdsAlreadyPaid, result.oldRegime.tdsAlreadyPaid],
      ['Net Balance Payable / (Refund)', result.newRegime.netBalancePayable, result.oldRegime.netBalancePayable],
      [
        'Effective Tax Rate (%)',
        result.newRegime.effectiveTaxRate.toFixed(2),
        result.oldRegime.effectiveTaxRate.toFixed(2),
      ],
      ['Monthly TDS Estimate', result.newRegime.monthlyTdsEstimate, result.oldRegime.monthlyTdsEstimate],
      ['Recommended Regime', result.recommendedRegime === 'new' ? 'Yes' : 'No', result.recommendedRegime === 'old' ? 'Yes' : 'No'],
      ['Estimated Annual Savings', result.savingsAmount, result.savingsAmount],
    ];

    const csv = rows.map((row) => row.map(escapeCsvCell).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `tax-report-${FY_LABEL.replace(/[^a-zA-Z0-9]+/g, '-')}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportJson = async () => {
    setBackupNotice(null);
    if (isAuthenticated) {
      setBackupBusy(true);
      try {
        const fullBackup = await dataApi.exportBackup();
        const blob = new Blob([JSON.stringify(fullBackup, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `tax-assistant-account-backup-${FY_LABEL.replace(/[^a-zA-Z0-9]+/g, '-')}.json`;
        a.click();
        URL.revokeObjectURL(url);
        setBackupNotice({
          type: 'ok',
          text: 'Exported full account backup (passwords, hashes, session tokens, and API keys excluded).',
        });
      } catch (err) {
        setBackupNotice({
          type: 'err',
          text: err instanceof Error ? err.message : 'Failed to export backup.',
        });
      } finally {
        setBackupBusy(false);
      }
      return;
    }

    const payload = {
      schemaVersion: 1,
      app: 'Tax Saving Assistant',
      exportedAt: new Date().toISOString(),
      financialYear: FY_LABEL,
      assessmentYear: AY_LABEL,
      profiles: [{ name: input.profileName, isActive: true, input }],
      plans: savedPlans,
      chatMessages: [],
      advisoryHistory: [],
      curriculumCompletedIds: [],
      advanceTaxPayments: [],
      skillWalletTasks: [],
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `tax-plans-local-backup-${FY_LABEL.replace(/[^a-zA-Z0-9]+/g, '-')}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setBackupNotice({ type: 'ok', text: 'Exported local browser backup JSON.' });
  };

  const handleBackupFileSelected = async (file: File | null) => {
    setBackupNotice(null);
    setPendingBackup(null);
    setConfirmReplace(false);
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      setBackupNotice({ type: 'err', text: 'Backup file exceeds the 2 MB limit.' });
      return;
    }
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as Record<string, unknown>;
      if (parsed.schemaVersion !== 1 || !Array.isArray(parsed.profiles)) {
        setBackupNotice({
          type: 'err',
          text: 'Invalid backup format. Expected a schemaVersion 1 Tax Saving Assistant JSON backup.',
        });
        return;
      }
      setPendingBackup(parsed);
    } catch {
      setBackupNotice({ type: 'err', text: 'Selected file is not valid JSON.' });
    }
  };

  const handleExecuteRestore = async () => {
    if (!pendingBackup || !isAuthenticated) return;
    if (restoreMode === 'replace' && !confirmReplace) {
      setConfirmReplace(true);
      return;
    }
    setBackupBusy(true);
    setBackupNotice(null);
    try {
      const summary = await dataApi.restoreBackup(restoreMode, pendingBackup);
      setPendingBackup(null);
      setConfirmReplace(false);
      setBackupNotice({
        type: 'ok',
        text: `Restored ${summary.profilesRestored} profile(s), ${summary.plansRestored} plan(s), ${summary.messagesRestored} chat message(s), ${summary.advisoriesRestored} advisory record(s), and ${summary.tasksRestored} Skill Wallet task(s).`,
      });
      onBackupRestored?.();
    } catch (err) {
      setBackupNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Backup restore failed.',
      });
    } finally {
      setBackupBusy(false);
    }
  };

  return (
    <div className="space-y-8">
      {/* Save Snapshot & Export Controls */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div>
            <h1 className="text-lg font-semibold text-slate-900">Save Current Tax Snapshot</h1>
            <p className="text-xs text-slate-500 mt-0.5">
              {isAuthenticated
                ? 'Stored securely in your SQLite account for cross-session comparison.'
                : 'Stored locally in your browser. Sign in to sync snapshots to SQLite.'}
            </p>
          </div>

          <form onSubmit={handleSave} className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label htmlFor="plan-name" className="text-xs font-medium text-slate-700">
                  Snapshot Label
                </label>
                <input
                  id="plan-name"
                  type="text"
                  maxLength={80}
                  value={planName}
                  onChange={(e) => {
                    setNameEdited(true);
                    setPlanName(e.target.value);
                  }}
                  className="w-full rounded-md border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="plan-notes" className="text-xs font-medium text-slate-700">
                  Optional Note
                </label>
                <input
                  id="plan-notes"
                  type="text"
                  maxLength={140}
                  value={planNotes}
                  onChange={(e) => setPlanNotes(e.target.value)}
                  placeholder="e.g. With 14% employer NPS"
                  className="w-full rounded-md border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="submit"
                className="px-4 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors flex items-center gap-2 whitespace-nowrap cursor-pointer"
              >
                <Save className="w-4 h-4" />
                <span>Save Snapshot</span>
              </button>
              {saveFeedback && <span className="text-xs text-teal-700">{saveFeedback}</span>}
            </div>
          </form>
        </section>

        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-lg font-semibold text-slate-900">Export Financial Reports</h2>
            <p className="text-xs text-slate-500">
              Download your FY 2025–26 computation summary or print a formatted A4 Tax Statement for CA review.
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={handleExportCsv}
              className="px-3.5 py-2 text-xs font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download CSV</span>
            </button>
            <button
              type="button"
              disabled={backupBusy}
              onClick={() => void handleExportJson()}
              className="px-3.5 py-2 text-xs font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 disabled:opacity-50 rounded-lg transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <FileJson className="w-3.5 h-3.5" />
              <span>Export JSON Backup</span>
            </button>
            {isAuthenticated && (
              <>
                <input
                  ref={backupFileRef}
                  type="file"
                  accept="application/json,.json"
                  className="hidden"
                  onChange={(e) => {
                    void handleBackupFileSelected(e.target.files?.[0] ?? null);
                    e.target.value = '';
                  }}
                />
                <button
                  type="button"
                  disabled={backupBusy}
                  onClick={() => backupFileRef.current?.click()}
                  className="px-3.5 py-2 text-xs font-medium text-teal-800 bg-teal-50 border border-teal-200 hover:bg-teal-100 rounded-lg transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Restore JSON</span>
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => window.print()}
              className="px-3.5 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print A4 Statement</span>
            </button>
          </div>
          {backupNotice && (
            <div
              className={`p-2.5 rounded-lg text-xs flex items-start gap-2 ${
                backupNotice.type === 'ok'
                  ? 'bg-teal-50 text-teal-900 border border-teal-200'
                  : 'bg-rose-50 text-rose-800 border border-rose-200'
              }`}
            >
              {backupNotice.type === 'ok' ? (
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5 text-teal-700" />
              ) : (
                <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-rose-700" />
              )}
              <span>{backupNotice.text}</span>
            </div>
          )}
        </section>
      </div>

      {/* Restore Backup Preview Panel */}
      {pendingBackup && isAuthenticated && (
        <section className="bg-white border border-teal-200 rounded-xl p-6 space-y-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-base font-semibold text-slate-900">Preview JSON Backup Before Restore</h2>
            <span className="text-xs font-mono text-slate-500">
              schemaVersion: {String(pendingBackup.schemaVersion)}
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs">
            <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-100">
              <div className="text-slate-500">Profiles</div>
              <div className="font-mono font-semibold text-slate-900">
                {Array.isArray(pendingBackup.profiles) ? pendingBackup.profiles.length : 0}
              </div>
            </div>
            <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-100">
              <div className="text-slate-500">Saved Plans</div>
              <div className="font-mono font-semibold text-slate-900">
                {Array.isArray(pendingBackup.plans) ? pendingBackup.plans.length : 0}
              </div>
            </div>
            <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-100">
              <div className="text-slate-500">Chat Messages</div>
              <div className="font-mono font-semibold text-slate-900">
                {Array.isArray(pendingBackup.chatMessages) ? pendingBackup.chatMessages.length : 0}
              </div>
            </div>
            <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-100">
              <div className="text-slate-500">Advisories</div>
              <div className="font-mono font-semibold text-slate-900">
                {Array.isArray(pendingBackup.advisoryHistory) ? pendingBackup.advisoryHistory.length : 0}
              </div>
            </div>
            <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-100">
              <div className="text-slate-500">M1–M5 Tasks</div>
              <div className="font-mono font-semibold text-slate-900">
                {Array.isArray(pendingBackup.skillWalletTasks) ? pendingBackup.skillWalletTasks.length : 0}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-5 text-xs text-slate-700">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="radio"
                name="restore-mode"
                checked={restoreMode === 'merge'}
                onChange={() => {
                  setRestoreMode('merge');
                  setConfirmReplace(false);
                }}
              />
              <span>Merge with existing account records</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="radio"
                name="restore-mode"
                checked={restoreMode === 'replace'}
                onChange={() => {
                  setRestoreMode('replace');
                  setConfirmReplace(false);
                }}
              />
              <span className="text-rose-800 font-medium">Replace existing account records</span>
            </label>
          </div>

          {confirmReplace && (
            <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-900">
              Warning: Replace mode deletes your current profiles, saved plans, chat history, advisories, advance tax rows, and M1–M5 task entries before restoring. Click &ldquo;Confirm Replace&rdquo; to proceed.
            </div>
          )}

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              disabled={backupBusy}
              onClick={() => void handleExecuteRestore()}
              className={`px-4 py-2 text-xs font-medium text-white rounded-lg cursor-pointer ${
                confirmReplace ? 'bg-rose-700 hover:bg-rose-800' : 'bg-teal-700 hover:bg-teal-800'
              }`}
            >
              {backupBusy
                ? 'Restoring…'
                : confirmReplace
                ? 'Confirm Replace & Restore'
                : restoreMode === 'merge'
                ? 'Restore (Merge)'
                : 'Continue to Confirm Replace'}
            </button>
            <button
              type="button"
              onClick={() => {
                setPendingBackup(null);
                setConfirmReplace(false);
              }}
              className="px-3 py-2 text-xs text-slate-600 hover:text-slate-900 cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </section>
      )}

      {/* Saved Scenarios Comparison Table */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Saved Tax Plans</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Compare your saved scenarios side by side or load any snapshot back into the calculator.
            </p>
          </div>
          <span className="text-xs font-mono tabular-nums text-slate-500">
            {savedPlans.length} {savedPlans.length === 1 ? 'plan' : 'plans'}
          </span>
        </div>

        {savedPlans.length === 0 ? (
          <div className="py-10 text-center border-t border-slate-100 space-y-1.5">
            <p className="text-sm font-medium text-slate-800">No saved snapshots yet.</p>
            <p className="text-xs text-slate-500">
              Save your current calculation above, then test a second scenario (such as adding NPS or a home loan) to compare them here.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm border-collapse min-w-[680px]">
              <thead>
                <tr className="border-b border-slate-200 text-xs text-slate-500">
                  <th className="py-2.5 text-left font-medium">Plan</th>
                  <th className="py-2.5 text-right font-medium">Gross Income</th>
                  <th className="py-2.5 text-right font-medium">New Tax</th>
                  <th className="py-2.5 text-right font-medium">Old Tax</th>
                  <th className="py-2.5 text-right font-medium">Best Choice</th>
                  <th className="py-2.5 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-[13px]">
                {savedPlans.map((plan) => (
                  <tr key={plan.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3 pr-4">
                      <div className="font-medium text-slate-900">{plan.name}</div>
                      <div className="text-xs text-slate-500">
                        {new Date(plan.savedAt).toLocaleDateString('en-IN', {
                          day: 'numeric',
                          month: 'short',
                          year: 'numeric',
                        })}
                        {plan.notes ? ` · ${plan.notes}` : ''}
                      </div>
                    </td>
                    <td className="py-3 text-right font-mono tabular-nums text-slate-800">
                      {formatINR(plan.summary.grossIncome)}
                    </td>
                    <td className="py-3 text-right font-mono tabular-nums text-slate-800">
                      {formatINR(plan.summary.newTax)}
                    </td>
                    <td className="py-3 text-right font-mono tabular-nums text-slate-800">
                      {formatINR(plan.summary.oldTax)}
                    </td>
                    <td className="py-3 text-right">
                      <span className="text-teal-700 font-medium">
                        {plan.summary.recommendedRegime === 'new' ? 'New' : 'Old'}
                      </span>
                      <span className="block text-[11px] font-mono tabular-nums text-slate-500">
                        saves {formatINR(plan.summary.savings)}
                      </span>
                    </td>
                    <td className="py-3 text-right">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onLoadPlan(plan)}
                          className="px-2.5 py-1 text-xs font-medium text-slate-700 hover:text-teal-800 border border-slate-200 hover:border-teal-300 rounded flex items-center gap-1 cursor-pointer"
                        >
                          <FolderOpen className="w-3.5 h-3.5" />
                          <span>Load</span>
                        </button>
                        <button
                          type="button"
                          aria-label={`Delete ${plan.name}`}
                          onClick={() => onDeletePlan(plan.id)}
                          className="p-1.5 text-slate-400 hover:text-red-700 rounded cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Active Statement Preview */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2 pb-3 border-b border-slate-200">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Active Tax Statement — {input.profileName}
            </h2>
            <p className="text-xs text-slate-500">
              {FY_LABEL} ({AY_LABEL}) · Preview matches the printable A4 report
            </p>
          </div>
          <div className="text-right">
            <div className="text-xs text-slate-500">Optimal Regime</div>
            <div className="text-sm font-semibold text-teal-700">
              {result.isTie
                ? 'Both Regimes Tied'
                : `${result.recommendedRegime === 'new' ? 'New Tax Regime' : 'Old Tax Regime'} (Saves ${formatINR(
                    result.savingsAmount
                  )})`}
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-[13px] border-collapse min-w-[460px]">
            <thead>
              <tr className="border-b border-slate-200 text-xs text-slate-500">
                <th className="py-2 text-left font-medium">Section / Item</th>
                <th className="py-2 text-right font-medium">New Regime</th>
                <th className="py-2 text-right font-medium">Old Regime</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              <tr>
                <td className="py-2 text-slate-700">Gross Total Income</td>
                <td className="py-2 text-right font-mono tabular-nums">
                  {formatINR(result.newRegime.grossTotalIncome)}
                </td>
                <td className="py-2 text-right font-mono tabular-nums">
                  {formatINR(result.oldRegime.grossTotalIncome)}
                </td>
              </tr>
              <tr>
                <td className="py-2 text-slate-700">Total Deductions &amp; Exemptions</td>
                <td className="py-2 text-right font-mono tabular-nums text-teal-700">
                  -{formatINR(result.newRegime.totalDeductionsAndExemptions)}
                </td>
                <td className="py-2 text-right font-mono tabular-nums text-teal-700">
                  -{formatINR(result.oldRegime.totalDeductionsAndExemptions)}
                </td>
              </tr>
              <tr>
                <td className="py-2 text-slate-700">Net Taxable Income (rounded u/s 288A)</td>
                <td className="py-2 text-right font-mono tabular-nums">
                  {formatINR(result.newRegime.taxableIncome)}
                </td>
                <td className="py-2 text-right font-mono tabular-nums">
                  {formatINR(result.oldRegime.taxableIncome)}
                </td>
              </tr>
              {(result.newRegime.specialRateTax > 0 || result.oldRegime.specialRateTax > 0) && (
                <tr>
                  <td className="py-2 text-slate-700">Special-Rate Capital Gains Tax</td>
                  <td className="py-2 text-right font-mono tabular-nums">
                    {formatINR(result.newRegime.specialRateTax)}
                  </td>
                  <td className="py-2 text-right font-mono tabular-nums">
                    {formatINR(result.oldRegime.specialRateTax)}
                  </td>
                </tr>
              )}
              <tr>
                <td className="py-2 text-slate-700">Tax After Rebate / Marginal Relief</td>
                <td className="py-2 text-right font-mono tabular-nums">
                  {formatINR(result.newRegime.taxAfterRebate)}
                </td>
                <td className="py-2 text-right font-mono tabular-nums">
                  {formatINR(result.oldRegime.taxAfterRebate)}
                </td>
              </tr>
              <tr>
                <td className="py-2 text-slate-700">Surcharge + Health &amp; Education Cess (4%)</td>
                <td className="py-2 text-right font-mono tabular-nums">
                  {formatINR(result.newRegime.surcharge + result.newRegime.cess)}
                </td>
                <td className="py-2 text-right font-mono tabular-nums">
                  {formatINR(result.oldRegime.surcharge + result.oldRegime.cess)}
                </td>
              </tr>
              <tr className="border-t-2 border-slate-900 font-semibold">
                <td className="py-3 text-slate-900">Net Tax Liability (rounded u/s 288B)</td>
                <td className="py-3 text-right font-mono tabular-nums">
                  {formatINR(result.newRegime.totalTax)}
                </td>
                <td className="py-3 text-right font-mono tabular-nums">
                  {formatINR(result.oldRegime.totalTax)}
                </td>
              </tr>
              {(result.newRegime.tdsAlreadyPaid > 0 || result.oldRegime.tdsAlreadyPaid > 0) && (
                <>
                  <tr className="text-xs text-slate-600">
                    <td className="py-2">Less: TDS / Advance Tax Paid</td>
                    <td className="py-2 text-right font-mono tabular-nums">
                      -{formatINR(result.newRegime.tdsAlreadyPaid)}
                    </td>
                    <td className="py-2 text-right font-mono tabular-nums">
                      -{formatINR(result.oldRegime.tdsAlreadyPaid)}
                    </td>
                  </tr>
                  <tr className="text-xs font-semibold">
                    <td className="py-2 text-slate-900">Final Payable / (Refund)</td>
                    <td className="py-2 text-right font-mono tabular-nums">
                      {result.newRegime.netBalancePayable < 0
                        ? `Refund ${formatINR(Math.abs(result.newRegime.netBalancePayable))}`
                        : formatINR(result.newRegime.netBalancePayable)}
                    </td>
                    <td className="py-2 text-right font-mono tabular-nums">
                      {result.oldRegime.netBalancePayable < 0
                        ? `Refund ${formatINR(Math.abs(result.oldRegime.netBalancePayable))}`
                        : formatINR(result.oldRegime.netBalancePayable)}
                    </td>
                  </tr>
                </>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
