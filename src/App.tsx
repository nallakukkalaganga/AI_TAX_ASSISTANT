import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Calculator,
  CalendarDays,
  FileBarChart2,
  FileUp,
  GitCompareArrows,
  LayoutDashboard,
  LogIn,
  LogOut,
  Menu,
  MessageSquareText,
  Printer,
  Save,
  SlidersHorizontal,
  User,
  X,
} from 'lucide-react';
import {
  computeTaxFromInput,
  DEFAULT_TAX_INPUT,
  FY_LABEL,
  normalizeTaxInput,
  STATUTORY_CAPS,
} from './lib/taxEngine.ts';
import type {
  AIAdvisoryResponse,
  ChatMessage,
  OptimizationOpportunity,
  SavedTaxPlan,
  TaxProfileInput,
} from './lib/taxTypes.ts';
import { formatINR } from './lib/formatters.ts';
import { authApi, dataApi, type PublicUser, type TaxProfileRecord } from './lib/apiClient.ts';
import type { SkillWalletTaskState } from './lib/curriculum.ts';
import { OverviewView } from './components/OverviewView.tsx';
import { CalculatorView } from './components/CalculatorView.tsx';
import { OptimizerView } from './components/OptimizerView.tsx';
import { AdvisorView, type AdvisoryHistoryEntry } from './components/AdvisorView.tsx';
import { ReportsView } from './components/ReportsView.tsx';
import { CurriculumView } from './components/CurriculumView.tsx';
import { AuthModal } from './components/AuthModal.tsx';
import { PrintableTaxStatement } from './components/PrintableTaxStatement.tsx';
import { ProfileSwitcher } from './components/ProfileSwitcher.tsx';
import { WhatIfView } from './components/WhatIfView.tsx';
import { DocumentImportView } from './components/DocumentImportView.tsx';
import {
  AdvanceTaxView,
  DEFAULT_ADVANCE_TAX_PAYMENTS,
  type AdvanceTaxPaymentItem,
} from './components/AdvanceTaxView.tsx';

type NavView =
  | 'overview'
  | 'calculator'
  | 'optimizer'
  | 'whatif'
  | 'documents'
  | 'advancetax'
  | 'advisor'
  | 'reports'
  | 'curriculum';

interface ToastState {
  message: string;
  actionLabel?: string;
  onAction?: () => void;
}

const STORAGE_KEYS = {
  input: 'tsa_fy2526_input_v1',
  plans: 'tsa_fy2526_plans_v1',
  curriculum: 'tsa_fy2526_curriculum_v1',
  skillWallet: 'tsa_fy2526_skill_wallet_v1',
  advanceTax: 'tsa_fy2526_advance_tax_v1',
};

const NAV_ITEMS: Array<{
  id: NavView;
  label: string;
  icon: typeof LayoutDashboard;
}> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'calculator', label: 'Tax Calculator', icon: Calculator },
  { id: 'optimizer', label: 'Optimizer', icon: SlidersHorizontal },
  { id: 'whatif', label: 'What-If Simulator', icon: GitCompareArrows },
  { id: 'documents', label: 'Form 16 Upload', icon: FileUp },
  { id: 'advancetax', label: 'Advance Tax', icon: CalendarDays },
  { id: 'advisor', label: 'AI Advisor', icon: MessageSquareText },
  { id: 'reports', label: 'Plans & Reports', icon: FileBarChart2 },
  { id: 'curriculum', label: 'Skill Wallet (M1–M5)', icon: BookOpen },
];

function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export default function App() {
  const [activeView, setActiveView] = useState<NavView>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [taxInput, setTaxInput] = useState<TaxProfileInput>(() => {
    const stored = readStorage<Partial<TaxProfileInput> | null>(STORAGE_KEYS.input, null);
    return normalizeTaxInput(stored);
  });

  const [savedPlans, setSavedPlans] = useState<SavedTaxPlan[]>(() =>
    readStorage<SavedTaxPlan[]>(STORAGE_KEYS.plans, [])
  );

  const [completedCurriculum, setCompletedCurriculum] = useState<string[]>(() =>
    readStorage<string[]>(STORAGE_KEYS.curriculum, [])
  );

  const [skillWalletTasks, setSkillWalletTasks] = useState<Record<string, SkillWalletTaskState>>(
    () => readStorage<Record<string, SkillWalletTaskState>>(STORAGE_KEYS.skillWallet, {})
  );

  const [advanceTaxPayments, setAdvanceTaxPayments] = useState<AdvanceTaxPaymentItem[]>(() =>
    readStorage<AdvanceTaxPaymentItem[]>(STORAGE_KEYS.advanceTax, DEFAULT_ADVANCE_TAX_PAYMENTS)
  );

  const [advisory, setAdvisory] = useState<AIAdvisoryResponse | null>(null);
  const [advisorySnapshotHash, setAdvisorySnapshotHash] = useState<string | null>(null);
  const [advisoryHistory, setAdvisoryHistory] = useState<AdvisoryHistoryEntry[]>([]);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [toast, setToast] = useState<ToastState | null>(null);

  const [currentUser, setCurrentUser] = useState<PublicUser | null>(null);
  const [profiles, setProfiles] = useState<TaxProfileRecord[]>([]);
  const [activeProfileId, setActiveProfileId] = useState<string | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [isSyncingAccount, setIsSyncingAccount] = useState(false);
  const advTaxSaveTimerRef = useRef<number | null>(null);
  const skillTaskTimersRef = useRef<Map<string, number>>(new Map());

  const result = useMemo(() => computeTaxFromInput(taxInput), [taxInput]);
  const currentInputHash = useMemo(() => JSON.stringify(taxInput), [taxInput]);
  const isAdvisoryStale = Boolean(
    advisory && advisorySnapshotHash !== null && advisorySnapshotHash !== currentInputHash
  );

  // Close mobile drawer or auth modal with Escape key
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMobileMenuOpen(false);
        setAuthModalOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const loadProfileScopedData = async (profileId: string, profileInput: TaxProfileInput) => {
    const [chatRes, advRes, advHistRes, advTaxRes] = await Promise.all([
      dataApi.getChatHistory(profileId),
      dataApi.getAdvisory(profileId),
      dataApi.getAdvisoryHistory(profileId),
      dataApi.getAdvanceTax(profileId),
    ]);
    setChatMessages(chatRes.messages);
    setAdvisory(advRes.advisory);
    setAdvisoryHistory(advHistRes.history);
    setAdvisorySnapshotHash(
      advRes.advisory ? JSON.stringify(normalizeTaxInput(profileInput)) : null
    );
    setAdvanceTaxPayments(
      advTaxRes.payments.length > 0 ? advTaxRes.payments : DEFAULT_ADVANCE_TAX_PAYMENTS
    );
  };

  const loadAccountData = async (options?: { seedFromCurrent?: boolean }) => {
    setIsSyncingAccount(true);
    try {
      const [profRes, plansRes, currRes, skillRes] = await Promise.all([
        dataApi.listProfiles(),
        dataApi.listPlans(),
        dataApi.getCurriculum(),
        dataApi.getSkillWallet(),
      ]);

      let nextProfiles = profRes.profiles;
      let activeProf = nextProfiles.find((p) => p.isActive) ?? nextProfiles[0] ?? null;

      if (options?.seedFromCurrent && activeProf) {
        const updated = await dataApi.updateProfile(activeProf.id, {
          name: taxInput.profileName,
          input: taxInput,
          isActive: true,
        });
        activeProf = updated.profile;
        nextProfiles = nextProfiles.map((p) => (p.id === activeProf!.id ? activeProf! : p));
        if (completedCurriculum.length > 0) {
          await dataApi.saveCurriculum(completedCurriculum);
        }
      } else if (activeProf) {
        setTaxInput(normalizeTaxInput(activeProf.input));
      }

      setProfiles(nextProfiles);

      if (activeProf) {
        setActiveProfileId(activeProf.id);
        await loadProfileScopedData(activeProf.id, activeProf.input);
      } else {
        setActiveProfileId(null);
      }

      setSavedPlans(plansRes.plans);
      if (!options?.seedFromCurrent || currRes.completedIds.length > 0) {
        setCompletedCurriculum(currRes.completedIds);
      }

      const taskMap: Record<string, SkillWalletTaskState> = {};
      for (const t of skillRes.tasks) {
        taskMap[t.taskId] = t;
      }
      if (!options?.seedFromCurrent || Object.keys(taskMap).length > 0) {
        setSkillWalletTasks(taskMap);
      }
    } catch {
      showToast('Could not sync account data right now.');
    } finally {
      setIsSyncingAccount(false);
    }
  };

  // Check active server-side SQLite session on boot
  useEffect(() => {
    let cancelled = false;
    authApi
      .me()
      .then((res) => {
        if (!cancelled && res.user) {
          setCurrentUser(res.user);
          void loadAccountData();
        }
      })
      .catch(() => {
        // Stay in guest mode if server check fails
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Debounced SQLite profile persistence when authenticated
  useEffect(() => {
    if (!currentUser || !activeProfileId || isSyncingAccount) return;
    const timer = window.setTimeout(() => {
      dataApi
        .updateProfile(activeProfileId, {
          name: taxInput.profileName,
          input: taxInput,
        })
        .catch(() => {
          // Silent retry on next edit
        });
    }, 800);
    return () => window.clearTimeout(timer);
  }, [taxInput, currentUser, activeProfileId, isSyncingAccount]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.input, JSON.stringify(taxInput));
    } catch {
      // Ignore storage quota errors
    }
  }, [taxInput]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.plans, JSON.stringify(savedPlans));
    } catch {
      // Ignore storage quota errors
    }
  }, [savedPlans]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.curriculum, JSON.stringify(completedCurriculum));
    } catch {
      // Ignore storage quota errors
    }
  }, [completedCurriculum]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.skillWallet, JSON.stringify(skillWalletTasks));
    } catch {
      // Ignore storage quota errors
    }
  }, [skillWalletTasks]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.advanceTax, JSON.stringify(advanceTaxPayments));
    } catch {
      // Ignore storage quota errors
    }
  }, [advanceTaxPayments]);

  const showToast = (message: string, action?: { label: string; onAction: () => void }) => {
    const next: ToastState = {
      message,
      actionLabel: action?.label,
      onAction: action?.onAction,
    };
    setToast(next);
    window.setTimeout(() => {
      setToast((prev) => (prev === next ? null : prev));
    }, action ? 6000 : 3200);
  };

  const handleAuthSuccess = (user: PublicUser, isNewAccount: boolean) => {
    setCurrentUser(user);
    void loadAccountData({ seedFromCurrent: isNewAccount });
    showToast(isNewAccount ? `Welcome, ${user.fullName}! Account synced to SQLite.` : `Signed in as ${user.fullName}`);
  };

  const handleLogout = async () => {
    try {
      await authApi.logout();
    } catch {
      // Clear local session state even if network hiccups
    }
    setCurrentUser(null);
    setProfiles([]);
    setActiveProfileId(null);
    setChatMessages([]);
    setAdvisory(null);
    setAdvisorySnapshotHash(null);
    setAdvisoryHistory([]);
    setAdvanceTaxPayments(
      readStorage<AdvanceTaxPaymentItem[]>(STORAGE_KEYS.advanceTax, DEFAULT_ADVANCE_TAX_PAYMENTS)
    );
    setSavedPlans(readStorage<SavedTaxPlan[]>(STORAGE_KEYS.plans, []));
    showToast('Signed out');
  };

  const handleSwitchProfile = async (profileId: string) => {
    if (!currentUser || profileId === activeProfileId) return;
    setIsSyncingAccount(true);
    try {
      const { profile } = await dataApi.updateProfile(profileId, { isActive: true });
      setProfiles((prev) =>
        prev.map((p) => (p.id === profile.id ? profile : { ...p, isActive: false }))
      );
      setActiveProfileId(profile.id);
      setTaxInput(normalizeTaxInput(profile.input));
      await loadProfileScopedData(profile.id, profile.input);
      showToast(`Switched to profile "${profile.name}"`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not switch profile.');
    } finally {
      setIsSyncingAccount(false);
    }
  };

  const handleCreateProfile = async (name: string) => {
    if (!currentUser) return;
    try {
      const freshInput = normalizeTaxInput({ ...DEFAULT_TAX_INPUT, profileName: name });
      const { profile } = await dataApi.createProfile({
        name,
        input: freshInput,
        setActive: true,
      });
      setProfiles((prev) => [profile, ...prev.map((p) => ({ ...p, isActive: false }))]);
      setActiveProfileId(profile.id);
      setTaxInput(profile.input);
      await loadProfileScopedData(profile.id, profile.input);
      showToast(`Created profile "${profile.name}"`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not create profile.');
    }
  };

  const handleRenameProfile = async (profileId: string, name: string) => {
    if (!currentUser) return;
    try {
      const { profile } = await dataApi.updateProfile(profileId, { name });
      setProfiles((prev) => prev.map((p) => (p.id === profile.id ? profile : p)));
      if (profileId === activeProfileId) {
        setTaxInput((prev) => ({ ...prev, profileName: profile.name }));
      }
      showToast(`Renamed profile to "${profile.name}"`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not rename profile.');
    }
  };

  const handleDeleteProfile = async (profileId: string) => {
    if (!currentUser) return;
    try {
      await dataApi.deleteProfile(profileId);
      const { profiles: refreshed } = await dataApi.listProfiles();
      setProfiles(refreshed);
      const nextActive = refreshed.find((p) => p.isActive) ?? refreshed[0] ?? null;
      if (nextActive) {
        setActiveProfileId(nextActive.id);
        setTaxInput(normalizeTaxInput(nextActive.input));
        await loadProfileScopedData(nextActive.id, nextActive.input);
      }
      showToast('Profile deleted');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not delete profile.');
    }
  };

  const handleSaveAdvanceTax = async (nextPayments: AdvanceTaxPaymentItem[]) => {
    setAdvanceTaxPayments(nextPayments);
    if (currentUser && activeProfileId) {
      if (advTaxSaveTimerRef.current !== null) {
        window.clearTimeout(advTaxSaveTimerRef.current);
      }
      const targetProfileId = activeProfileId;
      await new Promise<void>((resolve) => {
        advTaxSaveTimerRef.current = window.setTimeout(() => {
          dataApi
            .saveAdvanceTax(targetProfileId, nextPayments)
            .catch(() => {
              showToast('Could not save advance tax schedule to server.');
            })
            .finally(resolve);
        }, 400);
      });
    }
  };

  const handleUpdateSkillWalletTask = (nextTask: SkillWalletTaskState) => {
    setSkillWalletTasks((prev) => ({ ...prev, [nextTask.taskId]: nextTask }));
    if (currentUser) {
      const existing = skillTaskTimersRef.current.get(nextTask.taskId);
      if (existing !== undefined) {
        window.clearTimeout(existing);
      }
      const timer = window.setTimeout(() => {
        skillTaskTimersRef.current.delete(nextTask.taskId);
        dataApi
          .saveSkillWalletTask({
            taskId: nextTask.taskId,
            status: nextTask.status,
            evidenceNote: nextTask.evidenceNote,
            screenshotName: nextTask.screenshotName,
          })
          .catch(() => {
            showToast('Could not sync Skill Wallet task update.');
          });
      }, 400);
      skillTaskTimersRef.current.set(nextTask.taskId, timer);
    }
  };

  const handleClearChat = () => {
    const previous = chatMessages;
    setChatMessages([]);
    let cancelled = false;

    const timer = currentUser
      ? window.setTimeout(() => {
          if (!cancelled) {
            dataApi.clearChatHistory(activeProfileId).catch(() => {
              showToast('Could not clear server chat history.');
            });
          }
        }, 6000)
      : null;

    showToast('Conversation cleared', {
      label: 'Undo',
      onAction: () => {
        cancelled = true;
        if (timer !== null) window.clearTimeout(timer);
        setChatMessages(previous);
        setToast(null);
      },
    });
  };

  const handleAdvisoryGenerated = (nextAdv: AIAdvisoryResponse) => {
    setAdvisory(nextAdv);
    setAdvisorySnapshotHash(currentInputHash);
    setAdvisoryHistory((prev) => [
      { id: `adv-${Date.now()}`, advisory: nextAdv, generatedAt: nextAdv.generatedAt },
      ...prev.filter((h) => h.generatedAt !== nextAdv.generatedAt),
    ]);
  };

  const handleSavePlan = async (name: string, notes: string, overrideInput?: TaxProfileInput) => {
    const planInput = overrideInput ? structuredClone(overrideInput) : structuredClone(taxInput);
    const planResult = overrideInput ? computeTaxFromInput(planInput) : result;

    if (currentUser) {
      try {
        const { plan } = await dataApi.createPlan({
          profileId: activeProfileId,
          name,
          notes,
          input: planInput,
        });
        setSavedPlans((prev) => [plan, ...prev].slice(0, 50));
        showToast(`Saved "${name}" to your account`);
        return;
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Failed to save plan to server.');
        return;
      }
    }

    const newPlan: SavedTaxPlan = {
      id: `plan-${Date.now()}`,
      name,
      savedAt: new Date().toISOString(),
      notes,
      input: planInput,
      summary: {
        grossIncome: planResult.newRegime.grossTotalIncome,
        oldTax: planResult.oldRegime.totalTax,
        newTax: planResult.newRegime.totalTax,
        recommendedRegime: planResult.recommendedRegime,
        savings: planResult.savingsAmount,
      },
    };
    setSavedPlans((prev) => [newPlan, ...prev].slice(0, 25));
    showToast(`Saved "${name}"`);
  };

  const handleQuickSave = () => {
    const label = `${taxInput.profileName} · ${new Date().toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'short',
    })}`;
    void handleSavePlan(label, `${result.recommendedRegime === 'new' ? 'New' : 'Old'} Regime optimal`);
  };

  const handleLoadPlan = (plan: SavedTaxPlan) => {
    setTaxInput(structuredClone(plan.input));
    showToast(`Loaded "${plan.name}"`);
  };

  const handleDeletePlan = async (id: string) => {
    const removed = savedPlans.find((p) => p.id === id);
    if (!removed) return;

    if (currentUser) {
      try {
        await dataApi.deletePlan(id);
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Could not delete saved plan.');
        return;
      }
    }

    setSavedPlans((prev) => prev.filter((p) => p.id !== id));
    showToast(`Deleted "${removed.name}"`, {
      label: 'Undo',
      onAction: () => {
        setToast(null);
        if (currentUser) {
          dataApi
            .createPlan({
              profileId: activeProfileId,
              name: removed.name,
              notes: removed.notes,
              input: removed.input,
            })
            .then(({ plan }) => setSavedPlans((prev) => [plan, ...prev]))
            .catch(() => showToast('Could not restore deleted plan.'));
        } else {
          setSavedPlans((prev) => [removed, ...prev]);
        }
      },
    });
  };

  const handleApplyParsedUpdate = (partial: Record<string, unknown>, _note: string) => {
    const num = (v: unknown, fallback: number) =>
      typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.round(v) : fallback;

    setTaxInput((prev) => ({
      ...prev,
      ageGroup:
        partial.ageGroup === 'below60' ||
        partial.ageGroup === 'senior' ||
        partial.ageGroup === 'superSenior'
          ? partial.ageGroup
          : prev.ageGroup,
      employerType:
        partial.employerType === 'private' || partial.employerType === 'government'
          ? partial.employerType
          : prev.employerType,
      income: {
        ...prev.income,
        isSalaried:
          typeof partial.isSalaried === 'boolean' ? partial.isSalaried : prev.income.isSalaried,
        basicSalary: num(partial.basicSalary, prev.income.basicSalary),
        hraReceived: num(partial.hraReceived, prev.income.hraReceived),
        specialAllowanceAndBonus: num(
          partial.specialAllowanceAndBonus,
          prev.income.specialAllowanceAndBonus
        ),
        savingsInterest: num(partial.savingsInterest, prev.income.savingsInterest),
        fdAndOtherInterest: num(partial.fdAndOtherInterest, prev.income.fdAndOtherInterest),
        rentalIncome: num(partial.rentalIncome, prev.income.rentalIncome),
      },
      deductions: {
        ...prev.deductions,
        rentPaidAnnual: num(partial.rentPaidAnnual, prev.deductions.rentPaidAnnual),
        cityType:
          partial.cityType === 'metro' || partial.cityType === 'nonMetro'
            ? partial.cityType
            : prev.deductions.cityType,
        selfOccupiedHomeLoanInterest: num(
          partial.selfOccupiedHomeLoanInterest,
          prev.deductions.selfOccupiedHomeLoanInterest
        ),
        sec80CEpf: num(partial.sec80CEpf, prev.deductions.sec80CEpf),
        sec80CPpf: num(partial.sec80CPpf, prev.deductions.sec80CPpf),
        sec80CElss: num(partial.sec80CElss, prev.deductions.sec80CElss),
        sec80CLicAndTerm: num(partial.sec80CLicAndTerm, prev.deductions.sec80CLicAndTerm),
        sec80CHomeLoanPrincipal: num(
          partial.sec80CHomeLoanPrincipal,
          prev.deductions.sec80CHomeLoanPrincipal
        ),
        sec80CCD1B: num(partial.sec80CCD1B, prev.deductions.sec80CCD1B),
        sec80CCD2: num(partial.sec80CCD2, prev.deductions.sec80CCD2),
        sec80DSelfAndFamily: num(
          partial.sec80DSelfAndFamily,
          prev.deductions.sec80DSelfAndFamily
        ),
        sec80DParents: num(partial.sec80DParents, prev.deductions.sec80DParents),
        parentsAreSenior:
          typeof partial.parentsAreSenior === 'boolean'
            ? partial.parentsAreSenior
            : prev.deductions.parentsAreSenior,
        sec80EEducationLoan: num(
          partial.sec80EEducationLoan,
          prev.deductions.sec80EEducationLoan
        ),
      },
    }));
  };

  const handleApplyOpportunity = (key: OptimizationOpportunity['applyKey']) => {
    setTaxInput((prev) => {
      const basicPlusDa = prev.income.basicSalary + prev.income.dearnessAllowance;
      const next = structuredClone(prev);
      if (key === 'sec80C') {
        const currentWithoutOther =
          next.deductions.sec80CEpf +
          next.deductions.sec80CPpf +
          next.deductions.sec80CElss +
          next.deductions.sec80CLicAndTerm +
          next.deductions.sec80CHomeLoanPrincipal;
        if (currentWithoutOther >= STATUTORY_CAPS.sec80C) {
          showToast('Your itemized 80C entries already meet or exceed ₹1.5L.');
          return prev;
        }
        const needed = Math.max(0, STATUTORY_CAPS.sec80C - currentWithoutOther);
        next.deductions.sec80COther = needed;
        showToast('Applied full ₹1.5L Section 80C deduction');
      } else if (key === 'sec80CCD1B') {
        next.deductions.sec80CCD1B = STATUTORY_CAPS.sec80CCD1B;
        showToast('Applied full ₹50,000 Section 80CCD(1B) NPS');
      } else if (key === 'sec80CCD2') {
        next.deductions.sec80CCD2 = Math.round(basicPlusDa * 0.14);
        showToast(
          prev.employerType === 'government'
            ? 'Applied 14% Basic+DA Employer NPS (both regimes)'
            : 'Applied 14% Basic+DA Employer NPS (capped at 10% under Old Regime)'
        );
      } else if (key === 'sec80DSelf') {
        next.deductions.sec80DSelfAndFamily = result.sec80DCaps.selfCap;
        showToast('Applied full Section 80D (Self & Family)');
      } else if (key === 'sec80DParents') {
        next.deductions.sec80DParents = result.sec80DCaps.parentsCap;
        showToast('Applied full Section 80D (Parents)');
      } else if (key === 'sec24b') {
        next.deductions.selfOccupiedHomeLoanInterest = STATUTORY_CAPS.sec24bSelfOccupied;
        showToast('Applied full ₹2L Section 24(b) Home Loan Interest');
      }
      return next;
    });
  };

  const activeNavMeta = NAV_ITEMS.find((item) => item.id === activeView) ?? NAV_ITEMS[0];

  const navigate = (view: NavView) => {
    setActiveView(view);
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen bg-[#F6F7F9] text-slate-900 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 bg-white border-r border-slate-200 no-print">
        <div className="h-16 px-6 flex items-center border-b border-slate-200">
          <button
            type="button"
            onClick={() => navigate('overview')}
            className="text-[15px] font-bold tracking-tight text-slate-900 whitespace-nowrap cursor-pointer"
          >
            Tax Saving Assistant
          </button>
        </div>

        <div className="pt-3">
          <ProfileSwitcher
            isAuthenticated={Boolean(currentUser)}
            profiles={profiles}
            activeProfileId={activeProfileId}
            currentProfileName={taxInput.profileName}
            onSwitchProfile={(id) => void handleSwitchProfile(id)}
            onCreateProfile={handleCreateProfile}
            onRenameProfile={handleRenameProfile}
            onDeleteProfile={handleDeleteProfile}
            onOpenAuth={() => setAuthModalOpen(true)}
          />
        </div>

        <nav className="flex-1 px-3 py-3 space-y-1 overflow-y-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigate(item.id)}
                className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-[13px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  isActive
                    ? 'bg-teal-50 text-teal-800'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-teal-700' : 'text-slate-400'}`} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Quiet Sidebar Tax Summary */}
        <div className="p-5 border-t border-slate-200 space-y-2.5 text-xs">
          <div className="flex items-center justify-between text-slate-500">
            <span>{FY_LABEL}</span>
            <span>{currentUser ? 'SQLite Sync' : 'Guest Mode'}</span>
          </div>
          <div className="space-y-1">
            <div className="flex justify-between">
              <span className="text-slate-600">New Tax</span>
              <span className="font-mono tabular-nums font-medium text-slate-900">
                {formatINR(result.newRegime.totalTax)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600">Old Tax</span>
              <span className="font-mono tabular-nums font-medium text-slate-900">
                {formatINR(result.oldRegime.totalTax)}
              </span>
            </div>
          </div>
          <div className="pt-2 border-t border-slate-100 text-teal-700 font-medium">
            {result.isTie
              ? 'Both regimes tied'
              : `${result.recommendedRegime === 'new' ? 'New' : 'Old'} saves ${formatINR(
                  result.savingsAmount
                )}`}
          </div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden no-print">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside
            role="dialog"
            aria-modal="true"
            aria-label="Navigation menu"
            className="fixed inset-y-0 left-0 w-72 max-w-[85vw] bg-white shadow-xl flex flex-col"
          >
            <div className="h-16 px-5 flex items-center justify-between border-b border-slate-200">
              <span className="text-[15px] font-bold tracking-tight text-slate-900">
                Tax Saving Assistant
              </span>
              <button
                type="button"
                aria-label="Close navigation menu"
                onClick={() => setMobileMenuOpen(false)}
                className="p-2 text-slate-500 hover:text-slate-900 rounded-md cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="pt-3">
              <ProfileSwitcher
                isAuthenticated={Boolean(currentUser)}
                profiles={profiles}
                activeProfileId={activeProfileId}
                currentProfileName={taxInput.profileName}
                onSwitchProfile={(id) => {
                  void handleSwitchProfile(id);
                  setMobileMenuOpen(false);
                }}
                onCreateProfile={handleCreateProfile}
                onRenameProfile={handleRenameProfile}
                onDeleteProfile={handleDeleteProfile}
                onOpenAuth={() => {
                  setMobileMenuOpen(false);
                  setAuthModalOpen(true);
                }}
              />
            </div>
            <nav className="flex-1 px-3 py-3 space-y-1 overflow-y-auto">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const isActive = activeView === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigate(item.id)}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
                      isActive
                        ? 'bg-teal-50 text-teal-800'
                        : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                    }`}
                  >
                    <Icon
                      className={`w-4 h-4 shrink-0 ${isActive ? 'text-teal-700' : 'text-slate-400'}`}
                    />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Top Header Bar */}
        <header className="sticky top-0 z-30 h-16 bg-white/95 backdrop-blur border-b border-slate-200 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              aria-label="Open navigation menu"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900 rounded-md cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0 truncate">
              <span className="hidden sm:inline text-slate-500 whitespace-nowrap">
                {FY_LABEL}
              </span>
              <span className="hidden sm:inline text-slate-300" aria-hidden="true">
                /
              </span>
              <span className="font-semibold text-slate-900 truncate">
                {activeNavMeta.label}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {currentUser ? (
              <div className="flex items-center gap-2">
                <span
                  title={currentUser.email}
                  className="hidden md:flex items-center gap-1.5 text-xs text-slate-600 whitespace-nowrap"
                >
                  <User className="w-3.5 h-3.5 text-teal-700" />
                  <span className="max-w-[140px] truncate">{currentUser.fullName}</span>
                </span>
                <button
                  type="button"
                  onClick={() => void handleLogout()}
                  className="px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:border-slate-300 hover:text-slate-900 rounded-lg transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Sign Out</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setAuthModalOpen(true)}
                className="px-3 py-2 text-xs font-medium text-teal-800 bg-teal-50 border border-teal-200 hover:bg-teal-100 rounded-lg transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>Sign In</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleQuickSave}
              className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:border-slate-300 hover:text-slate-900 rounded-lg transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span>Save Plan</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="hidden sm:flex px-3.5 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print Report</span>
            </button>
          </div>
        </header>

        {/* Active View Viewport (hidden in print; dedicated A4 statement prints instead) */}
        <main className="flex-1 w-full max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-8 no-print">
          {activeView === 'overview' && (
            <OverviewView
              input={taxInput}
              result={result}
              onApplyPreset={(presetInput) => {
                setTaxInput(structuredClone(presetInput));
                showToast(`Loaded preset: ${presetInput.profileName}`);
              }}
              onApplyParsedUpdate={handleApplyParsedUpdate}
              onNavigate={navigate}
            />
          )}

          {activeView === 'calculator' && (
            <CalculatorView
              input={taxInput}
              result={result}
              onChange={(next) => {
                setTaxInput(next);
              }}
              onReset={() => {
                const previous = structuredClone(taxInput);
                setTaxInput(DEFAULT_TAX_INPUT);
                showToast('Reset to default profile', {
                  label: 'Undo',
                  onAction: () => {
                    setTaxInput(previous);
                    setToast(null);
                  },
                });
              }}
            />
          )}

          {activeView === 'optimizer' && (
            <OptimizerView
              input={taxInput}
              result={result}
              onApplyOpportunity={handleApplyOpportunity}
              onNavigate={navigate}
            />
          )}

          {activeView === 'whatif' && (
            <WhatIfView
              baseInput={taxInput}
              onSaveScenarioAsPlan={(name, notes, scenarioInput) =>
                void handleSavePlan(name, notes, scenarioInput)
              }
            />
          )}

          {activeView === 'documents' && (
            <DocumentImportView
              currentInput={taxInput}
              onImportToProfile={(nextInput, msg) => {
                setTaxInput(normalizeTaxInput(nextInput));
                showToast(msg);
              }}
            />
          )}

          {activeView === 'advancetax' && (
            <AdvanceTaxView
              input={taxInput}
              result={result}
              payments={advanceTaxPayments}
              isAuthenticated={Boolean(currentUser)}
              onSavePayments={handleSaveAdvanceTax}
            />
          )}

          {activeView === 'advisor' && (
            <AdvisorView
              input={taxInput}
              result={result}
              advisory={advisory}
              isAdvisoryStale={isAdvisoryStale}
              advisoryHistory={advisoryHistory}
              onAdvisoryChange={setAdvisory}
              onAdvisoryGenerated={handleAdvisoryGenerated}
              messages={chatMessages}
              onMessagesChange={setChatMessages}
              activeProfileId={activeProfileId}
              onClearChat={() => void handleClearChat()}
            />
          )}

          {activeView === 'reports' && (
            <ReportsView
              input={taxInput}
              result={result}
              savedPlans={savedPlans}
              isAuthenticated={Boolean(currentUser)}
              onSavePlan={handleSavePlan}
              onLoadPlan={handleLoadPlan}
              onDeletePlan={handleDeletePlan}
              onBackupRestored={() => void loadAccountData()}
            />
          )}

          {activeView === 'curriculum' && (
            <CurriculumView
              taskStates={skillWalletTasks}
              isAuthenticated={Boolean(currentUser)}
              onUpdateTask={handleUpdateSkillWalletTask}
              onJumpToView={navigate}
            />
          )}
        </main>

        {/* Dedicated Print-Only A4 Tax Statement */}
        <PrintableTaxStatement input={taxInput} result={result} />

        {/* Quiet Educational Footer */}
        <footer className="mt-auto px-4 sm:px-6 lg:px-8 py-5 border-t border-slate-200 text-xs text-slate-500 flex flex-col sm:flex-row sm:items-center justify-between gap-2 no-print">
          <span>
            Tax Saving Assistant · FY 2025–26 (AY 2026–27) slab &amp; deduction estimation
          </span>
          <span>
            For educational tax planning; verify final ITR filings with a Chartered Accountant.
          </span>
        </footer>
      </div>

      <AuthModal
        open={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        onSuccess={handleAuthSuccess}
      />

      {/* Transient Feedback Toast with Optional Undo Action */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-5 right-5 z-50 px-4 py-2.5 bg-slate-900 text-white text-xs font-medium rounded-lg shadow-lg flex items-center gap-3 no-print"
        >
          <span>{toast.message}</span>
          {toast.actionLabel && toast.onAction && (
            <button
              type="button"
              onClick={toast.onAction}
              className="text-teal-300 hover:text-teal-200 font-semibold underline underline-offset-2 cursor-pointer whitespace-nowrap"
            >
              {toast.actionLabel}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
