import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  History,
  Loader2,
  RefreshCw,
  RotateCcw,
  Send,
  Square,
  Trash2,
} from 'lucide-react';
import type {
  AIAdvisoryResponse,
  ChatMessage,
  TaxComparisonResult,
  TaxProfileInput,
} from '../lib/taxTypes.ts';
import { formatINR } from '../lib/formatters.ts';
import { SafeMarkdown } from './SafeMarkdown.tsx';

export interface AdvisoryHistoryEntry {
  id: string;
  advisory: AIAdvisoryResponse;
  generatedAt: string;
}

interface AdvisorViewProps {
  input: TaxProfileInput;
  result: TaxComparisonResult;
  advisory: AIAdvisoryResponse | null;
  isAdvisoryStale?: boolean;
  advisoryHistory?: AdvisoryHistoryEntry[];
  onAdvisoryChange: (next: AIAdvisoryResponse | null) => void;
  onAdvisoryGenerated?: (next: AIAdvisoryResponse) => void;
  messages: ChatMessage[];
  onMessagesChange: React.Dispatch<React.SetStateAction<ChatMessage[]>>;
  activeProfileId?: string | null;
  onClearChat?: () => void;
}

const SUGGESTED_QUESTIONS = [
  'Why is my recommended regime better this year?',
  'How does Section 87A marginal relief work for FY 2025–26?',
  'Should I ask HR for Section 80CCD(2) Employer NPS under the New Regime?',
  'How much extra deduction do I need to switch to the Old Regime?',
];

export const AdvisorView: React.FC<AdvisorViewProps> = ({
  input,
  result,
  advisory,
  isAdvisoryStale = false,
  advisoryHistory = [],
  onAdvisoryChange,
  onAdvisoryGenerated,
  messages,
  onMessagesChange,
  activeProfileId = null,
  onClearChat,
}) => {
  const [activeTab, setActiveTab] = useState<'plan' | 'chat'>('plan');
  const [isGenerating, setIsGenerating] = useState(false);
  const [advisoryError, setAdvisoryError] = useState<{ message: string; isQuota: boolean } | null>(null);

  const [draft, setDraft] = useState('');
  const [isStreaming, setIsStreaming] = useState(false);
  const [chatError, setChatError] = useState<{ message: string; isQuota: boolean } | null>(null);
  const [lastFailedPrompt, setLastFailedPrompt] = useState<string | null>(null);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isStreaming]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => {
        setCopiedId((prev) => (prev === id ? null : prev));
      }, 2000);
    } catch {
      // Clipboard unavailable in restricted browser context
    }
  };

  const handleGeneratePlan = async () => {
    setIsGenerating(true);
    setAdvisoryError(null);
    try {
      const response = await fetch('/api/ai/advise', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'TaxSavingAssistant',
        },
        body: JSON.stringify({
          taxInput: input,
          profileId: activeProfileId,
        }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) {
        const isQuota = response.status === 429 || data?.code === 'AI_QUOTA_EXCEEDED';
        setAdvisoryError({
          isQuota,
          message:
            (data && typeof data.error === 'string' && data.error) ||
            (isQuota
              ? 'AI service quota has been reached for now. Please try again after the quota resets.'
              : 'Could not generate personalised plan.'),
        });
        return;
      }
      const nextAdv = data as AIAdvisoryResponse;
      if (onAdvisoryGenerated) {
        onAdvisoryGenerated(nextAdv);
      } else {
        onAdvisoryChange(nextAdv);
      }
    } catch (err) {
      setAdvisoryError({
        isQuota: false,
        message: err instanceof Error ? err.message : 'Unable to reach AI advisory service.',
      });
    } finally {
      setIsGenerating(false);
    }
  };

  const handleStopGenerating = () => {
    abortRef.current?.abort();
  };

  const sendChatMessage = async (textToSend: string) => {
    const trimmed = textToSend.trim();
    if (!trimmed || isStreaming) return;

    setChatError(null);
    setLastFailedPrompt(null);
    setDraft('');

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: trimmed,
      timestamp: new Date().toISOString(),
    };
    const assistantId = `a-${Date.now() + 1}`;
    const placeholderAssistant: ChatMessage = {
      id: assistantId,
      role: 'assistant',
      content: '',
      timestamp: new Date().toISOString(),
    };

    const priorHistory = messages.slice(-10).map((m) => ({
      role: m.role,
      content: m.content,
    }));

    onMessagesChange((prev) => [...prev, userMsg, placeholderAssistant]);
    setIsStreaming(true);

    const controller = new AbortController();
    abortRef.current = controller;
    let accumulated = '';

    try {
      const response = await fetch('/api/ai/chat', {
        method: 'POST',
        credentials: 'include',
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'TaxSavingAssistant',
        },
        body: JSON.stringify({
          profileId: activeProfileId,
          message: trimmed,
          history: priorHistory,
          taxInput: input,
        }),
      });

      if (!response.ok) {
        const errData = await response.json().catch(() => ({ error: 'Chat request failed.' }));
        const isQuota = response.status === 429 || errData?.code === 'AI_QUOTA_EXCEEDED';
        const err = new Error(
          errData?.error ||
            (isQuota
              ? 'AI service quota has been reached for now. Please try again after the quota resets.'
              : 'Unable to stream response.')
        ) as Error & { isQuota?: boolean };
        err.isQuota = isQuota;
        throw err;
      }

      const reader = response.body?.getReader();
      if (!reader) {
        throw new Error('Response stream unavailable.');
      }

      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';

        for (const rawLine of lines) {
          const line = rawLine.trim();
          if (!line.startsWith('data:')) continue;
          const payload = line.slice(5).trim();
          if (payload === '[DONE]') continue;
          try {
            const parsed = JSON.parse(payload);
            if (parsed.error) {
              const streamErr = new Error(parsed.error) as Error & { isQuota?: boolean };
              streamErr.isQuota = parsed.code === 'AI_QUOTA_EXCEEDED';
              throw streamErr;
            }
            if (parsed.text) {
              accumulated += parsed.text;
              onMessagesChange((prev) =>
                prev.map((m) => (m.id === assistantId ? { ...m, content: accumulated } : m))
              );
            }
          } catch (e) {
            if (e instanceof Error && e.message !== 'Unexpected end of JSON input') {
              throw e;
            }
          }
        }
      }

      if (!accumulated) {
        onMessagesChange((prev) => prev.filter((m) => m.id !== assistantId));
        throw new Error('Received an empty response from the advisor.');
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        if (!accumulated) {
          onMessagesChange((prev) => prev.filter((m) => m.id !== assistantId));
        } else {
          onMessagesChange((prev) =>
            prev.map((m) =>
              m.id === assistantId ? { ...m, content: `${accumulated}\n\n*(Generation stopped.)*` } : m
            )
          );
        }
        return;
      }
      const isQuota = Boolean((err as { isQuota?: boolean } | null)?.isQuota);
      const msg = err instanceof Error ? err.message : 'Streaming failed.';
      setChatError({ message: msg, isQuota });
      setLastFailedPrompt(trimmed);
      onMessagesChange((prev) =>
        prev.filter((m) => !(m.id === assistantId && !m.content))
      );
    } finally {
      abortRef.current = null;
      setIsStreaming(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Mode Switch */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">AI Tax Advisor</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Grounded directly in your live FY 2025–26 numbers · Gross{' '}
            <span className="font-mono tabular-nums text-slate-700">
              {formatINR(result.newRegime.grossTotalIncome)}
            </span>{' '}
            · Optimal:{' '}
            <span className="text-teal-700 font-medium">
              {result.recommendedRegime === 'new' ? 'New Regime' : 'Old Regime'}
            </span>
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start sm:self-auto shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('plan')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'plan'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Action Plan
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('chat')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'chat'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Ask Assistant
          </button>
        </div>
      </section>

      {activeTab === 'plan' ? (
        <div className="space-y-6">
          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Personalised Optimisation Strategy
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Analyses unused statutory caps, employer NPS restructuring, and regime crossover thresholds.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-auto shrink-0">
                {advisoryHistory.length > 1 && (
                  <label className="flex items-center gap-1.5 text-xs text-slate-600">
                    <History className="w-3.5 h-3.5 text-slate-400" />
                    <span className="sr-only">Past Advisory Plans</span>
                    <select
                      value={advisory?.generatedAt ?? ''}
                      onChange={(e) => {
                        const picked = advisoryHistory.find((h) => h.generatedAt === e.target.value);
                        if (picked) onAdvisoryChange(picked.advisory);
                      }}
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-700 focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
                    >
                      {advisoryHistory.map((h) => (
                        <option key={h.id} value={h.generatedAt}>
                          {new Date(h.generatedAt).toLocaleString('en-IN', {
                            day: 'numeric',
                            month: 'short',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}{' '}
                          · {h.advisory.recommendedRegime === 'new' ? 'New' : 'Old'}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                <button
                  type="button"
                  disabled={isGenerating}
                  onClick={handleGeneratePlan}
                  className="px-4 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 disabled:bg-slate-300 rounded-lg transition-colors whitespace-nowrap shrink-0 flex items-center gap-2 cursor-pointer"
                >
                  {isGenerating ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <RefreshCw className="w-4 h-4" />
                  )}
                  <span>
                    {isGenerating
                      ? 'Analysing Profile…'
                      : advisory
                      ? 'Regenerate Plan'
                      : 'Generate Plan'}
                  </span>
                </button>
              </div>
            </div>

            {advisory && isAdvisoryStale && (
              <div
                role="status"
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-900"
              >
                <div className="flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                  <span>
                    Your financial inputs have changed since this advisory was generated. Previous
                    recommendations are preserved below — regenerate to update them with your latest
                    tax figures.
                  </span>
                </div>
                <button
                  type="button"
                  disabled={isGenerating}
                  onClick={handleGeneratePlan}
                  className="px-3 py-1.5 font-medium text-amber-900 bg-white border border-amber-300 hover:bg-amber-100 rounded-md whitespace-nowrap shrink-0 cursor-pointer self-start sm:self-auto"
                >
                  Update Now
                </button>
              </div>
            )}

            {advisoryError && (
              <div
                role="alert"
                className={`flex flex-wrap items-start justify-between gap-3 text-xs rounded-lg px-4 py-3 border ${
                  advisoryError.isQuota
                    ? 'text-amber-900 bg-amber-50 border-amber-200'
                    : 'text-red-700 bg-red-50 border-red-200'
                }`}
              >
                <div className="flex items-start gap-2 max-w-2xl">
                  <AlertCircle
                    className={`w-4 h-4 shrink-0 mt-0.5 ${
                      advisoryError.isQuota ? 'text-amber-700' : 'text-red-600'
                    }`}
                  />
                  <div className="space-y-0.5">
                    {advisoryError.isQuota && (
                      <p className="font-semibold text-amber-950">AI Quota Temporarily Reached</p>
                    )}
                    <p>{advisoryError.message}</p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={isGenerating}
                  onClick={handleGeneratePlan}
                  className={`inline-flex items-center gap-1 font-medium px-3 py-1.5 rounded-md border whitespace-nowrap shrink-0 cursor-pointer ${
                    advisoryError.isQuota
                      ? 'bg-white border-amber-300 text-amber-900 hover:bg-amber-100'
                      : 'bg-white border-red-200 text-red-700 hover:bg-red-100'
                  }`}
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Retry</span>
                </button>
              </div>
            )}

            {!advisory && !isGenerating && !advisoryError && (
              <div className="py-10 text-center border-t border-slate-100 space-y-2">
                <p className="text-sm font-medium text-slate-800">
                  No personalised plan generated yet for this profile.
                </p>
                <p className="text-xs text-slate-500 max-w-md mx-auto">
                  Click &ldquo;Generate Plan&rdquo; above to get prioritized FY 2025–26 recommendations tailored to your exact income, age group, and deductions.
                </p>
              </div>
            )}

            {isGenerating && !advisory && (
              <div className="py-8 border-t border-slate-100 space-y-3 animate-pulse">
                <div className="h-4 bg-slate-100 rounded w-3/4" />
                <div className="h-4 bg-slate-100 rounded w-1/2" />
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-4">
                  <div className="h-28 bg-slate-100 rounded-lg" />
                  <div className="h-28 bg-slate-100 rounded-lg" />
                </div>
              </div>
            )}

            {advisory && (
              <div className="pt-5 border-t border-slate-100 space-y-6">
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <span>
                        Recommended:{' '}
                        <strong className="text-teal-700">
                          {advisory.recommendedRegime === 'new' ? 'New Regime' : 'Old Regime'}
                        </strong>
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        Generated {new Date(advisory.generatedAt).toLocaleString('en-IN')}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const text = [
                          `FY 2025-26 Tax Action Plan (${advisory.recommendedRegime === 'new' ? 'New' : 'Old'} Regime)`,
                          advisory.executiveSummary,
                          ...advisory.recommendations.map(
                            (r, idx) =>
                              `${idx + 1}. ${r.title} (${r.section} · Est. ${formatINR(r.estimatedAnnualSaving)}/yr)\n   ${r.rationale}\n   Next step: ${r.actionStep}`
                          ),
                        ].join('\n\n');
                        void handleCopy('advisory-full', text);
                      }}
                      className="text-xs text-slate-500 hover:text-slate-900 flex items-center gap-1 cursor-pointer"
                    >
                      {copiedId === 'advisory-full' ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-teal-700" />
                          <span className="text-teal-700">Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Copy Plan</span>
                        </>
                      )}
                    </button>
                  </div>
                  <p className="text-[15px] text-slate-800 leading-relaxed max-w-3xl">
                    {advisory.executiveSummary}
                  </p>
                  <p className="text-xs text-slate-500">{advisory.confidenceNote}</p>
                </div>

                <div className="divide-y divide-slate-100 border-t border-slate-100">
                  {advisory.recommendations.map((rec, index) => (
                    <article key={`${rec.section}-${index}`} className="py-5 space-y-2">
                      <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                            <span>{String(index + 1).padStart(2, '0')}.</span>
                            <span className="font-medium text-slate-700">{rec.section}</span>
                            <span aria-hidden="true">·</span>
                            <span>{rec.priority} Priority</span>
                            <span aria-hidden="true">·</span>
                            <span>{rec.regimeImpact}</span>
                          </div>
                          <h3 className="text-[15px] font-semibold text-slate-900">{rec.title}</h3>
                        </div>
                        {rec.estimatedAnnualSaving > 0 && (
                          <div className="text-sm font-mono font-semibold tabular-nums text-teal-700 shrink-0">
                            Est. {formatINR(rec.estimatedAnnualSaving)} / yr
                          </div>
                        )}
                      </div>
                      <p className="text-sm text-slate-600 leading-relaxed max-w-3xl">
                        {rec.rationale}
                      </p>
                      <p className="text-xs text-slate-800">
                        <span className="font-semibold">Next step:</span> {rec.actionStep}
                      </p>
                    </article>
                  ))}
                </div>

                {advisory.cautions && advisory.cautions.length > 0 && (
                  <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 space-y-1.5">
                    <h4 className="text-xs font-semibold text-slate-800">Key Considerations</h4>
                    <ul className="space-y-1 text-xs text-slate-600 list-disc pl-4">
                      {advisory.cautions.map((c, idx) => (
                        <li key={idx}>{c}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </section>
        </div>
      ) : (
        <section className="bg-white border border-slate-200 rounded-xl flex flex-col min-h-[540px] max-h-[720px]">
          {/* Chat Header */}
          <div className="px-4 sm:px-6 py-3.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-slate-500">
              Ask any FY 2025–26 tax question. Replies use your live verified calculator figures.
            </p>
            {messages.length > 0 && (
              confirmClearOpen ? (
                <div className="flex items-center gap-2 text-xs">
                  <span className="text-slate-600">Clear conversation?</span>
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmClearOpen(false);
                      if (onClearChat) {
                        onClearChat();
                      } else {
                        onMessagesChange([]);
                      }
                    }}
                    className="px-2.5 py-1 font-medium text-white bg-red-600 hover:bg-red-700 rounded cursor-pointer"
                  >
                    Yes, Clear
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClearOpen(false)}
                    className="px-2.5 py-1 font-medium text-slate-600 hover:text-slate-900 border border-slate-200 rounded cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={isStreaming}
                  onClick={() => setConfirmClearOpen(true)}
                  className="text-xs text-slate-500 hover:text-red-700 disabled:opacity-40 flex items-center gap-1 whitespace-nowrap cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Clear</span>
                </button>
              )
            )}
          </div>

          {/* Messages Viewport */}
          <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-5 space-y-4">
            {messages.length === 0 ? (
              <div className="h-full flex flex-col justify-center items-center text-center space-y-5 py-8">
                <div className="space-y-1.5 max-w-md">
                  <h2 className="text-base font-semibold text-slate-900">
                    Start a tax planning conversation
                  </h2>
                  <p className="text-xs text-slate-500 leading-relaxed">
                    Get formatted explanations of slab rules, HRA calculations, NPS restructuring, or why one regime beats the other for your income.
                  </p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-w-xl w-full">
                  {SUGGESTED_QUESTIONS.map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => void sendChatMessage(q)}
                      className="text-left p-3 text-xs text-slate-700 bg-slate-50 hover:bg-teal-50 border border-slate-200 hover:border-teal-300 rounded-lg transition-colors cursor-pointer"
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[90%] sm:max-w-[82%] rounded-xl px-4 py-3 ${
                      msg.role === 'user'
                        ? 'bg-slate-900 text-white text-sm leading-relaxed whitespace-pre-wrap'
                        : 'bg-slate-50 border border-slate-200 text-slate-800'
                    }`}
                  >
                    <div
                      className={`flex items-center justify-between gap-4 mb-1.5 text-[11px] ${
                        msg.role === 'user' ? 'text-slate-300' : 'text-slate-500'
                      }`}
                    >
                      <span className="font-medium">
                        {msg.role === 'user' ? 'You' : 'Tax Advisor'}
                      </span>
                      <div className="flex items-center gap-2">
                        {msg.timestamp && (
                          <span>
                            {new Date(msg.timestamp).toLocaleTimeString('en-IN', {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                        )}
                        {msg.role === 'assistant' && msg.content && (
                          <button
                            type="button"
                            aria-label="Copy assistant reply"
                            onClick={() => void handleCopy(msg.id, msg.content)}
                            className="inline-flex items-center gap-1 text-slate-500 hover:text-teal-700 cursor-pointer"
                          >
                            {copiedId === msg.id ? (
                              <>
                                <Check className="w-3 h-3 text-teal-700" />
                                <span className="text-teal-700">Copied</span>
                              </>
                            ) : (
                              <Copy className="w-3 h-3" />
                            )}
                          </button>
                        )}
                      </div>
                    </div>

                    {msg.role === 'user' ? (
                      msg.content
                    ) : msg.content ? (
                      <SafeMarkdown content={msg.content} />
                    ) : (
                      <div className="flex items-center gap-2 text-xs text-slate-500 py-1">
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-teal-700" />
                        <span>Generating response…</span>
                      </div>
                    )}
                  </div>
                </div>
              ))
            )}
            <div ref={messagesEndRef} />
          </div>

          {chatError && (
            <div
              role="alert"
              className={`mx-4 sm:mx-6 mb-3 flex flex-wrap items-start justify-between gap-2 text-xs rounded-lg px-3.5 py-2.5 border ${
                chatError.isQuota
                  ? 'text-amber-900 bg-amber-50 border-amber-200'
                  : 'text-red-700 bg-red-50 border-red-200'
              }`}
            >
              <div className="flex items-start gap-2 max-w-2xl">
                <AlertCircle
                  className={`w-4 h-4 shrink-0 mt-0.5 ${
                    chatError.isQuota ? 'text-amber-700' : 'text-red-600'
                  }`}
                />
                <div className="space-y-0.5">
                  {chatError.isQuota && (
                    <p className="font-semibold text-amber-950">AI Quota Temporarily Reached</p>
                  )}
                  <p>{chatError.message}</p>
                </div>
              </div>
              {lastFailedPrompt && (
                <button
                  type="button"
                  disabled={isStreaming}
                  onClick={() => void sendChatMessage(lastFailedPrompt)}
                  className={`inline-flex items-center gap-1 font-medium px-2.5 py-1 rounded border whitespace-nowrap shrink-0 cursor-pointer ${
                    chatError.isQuota
                      ? 'bg-white border-amber-300 text-amber-900 hover:bg-amber-100'
                      : 'bg-white border-red-200 text-red-700 hover:bg-red-100'
                  }`}
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Retry</span>
                </button>
              )}
            </div>
          )}

          {/* Input Bar */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendChatMessage(draft);
            }}
            className="p-3 sm:p-4 border-t border-slate-100 flex gap-2.5"
          >
            <input
              type="text"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              disabled={isStreaming}
              placeholder="Ask about deductions, Section 87A rebate, or regime switching…"
              className="flex-1 min-w-0 rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600 disabled:bg-slate-50"
            />
            {isStreaming ? (
              <button
                type="button"
                onClick={handleStopGenerating}
                className="px-4 py-2.5 text-sm font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0 flex items-center gap-2 cursor-pointer"
              >
                <Square className="w-3.5 h-3.5 fill-current" />
                <span>Stop</span>
              </button>
            ) : (
              <button
                type="submit"
                disabled={!draft.trim()}
                className="px-4 py-2.5 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 disabled:bg-slate-300 rounded-lg transition-colors whitespace-nowrap shrink-0 flex items-center gap-2 cursor-pointer"
              >
                <Send className="w-4 h-4" />
                <span className="hidden sm:inline">Send</span>
              </button>
            )}
          </form>
        </section>
      )}
    </div>
  );
};
