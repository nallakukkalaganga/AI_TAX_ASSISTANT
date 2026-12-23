import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { GoogleGenAI } from '@google/genai';
import { z } from 'zod';
import { computeTaxFromInput, FY_LABEL, AY_LABEL } from './src/lib/taxEngine.ts';
import type { TaxProfileInput } from './src/lib/taxTypes.ts';
import { TaxDatabase, toPublicUser } from './server/db.ts';
import {
  clearSessionCookie,
  createAuthMiddleware,
  createRateLimiter,
  generateSessionToken,
  hashPassword,
  setSessionCookie,
  verifyCsrfOrigin,
  verifyPassword,
  type AuthenticatedRequest,
} from './server/auth.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const MODEL_NAME = 'gemini-helium';
const FALLBACK_MODEL_NAMES = ['gemini-3.5-flash-lite'] as const;
const AI_MODELS = [MODEL_NAME, ...FALLBACK_MODEL_NAMES] as const;
const QUOTA_COOLDOWN_MS = 5 * 60 * 1000; // 5 min default cooldown when a model returns 429
const OVERLOAD_COOLDOWN_MS = 60 * 1000; // 1 min cooldown when a model returns 503 high demand
const modelCooldownUntil = new Map<string, number>();
const AI_JSON_TIMEOUT_MS = 25_000;
const AI_CHAT_TIMEOUT_MS = 45_000;
const AI_DOC_TIMEOUT_MS = 45_000;
const MAX_PDF_BYTES = 6 * 1024 * 1024; // 6 MB decoded PDF limit

const amountSchema = z.number().finite().min(0).max(1_000_000_000);

const taxInputSchema = z.object({
  profileName: z.string().trim().max(80).default('Taxpayer Profile'),
  ageGroup: z.enum(['below60', 'senior', 'superSenior']),
  employerType: z.enum(['private', 'government']),
  residency: z.enum(['resident', 'nonResident']),
  income: z.object({
    basicSalary: amountSchema,
    dearnessAllowance: amountSchema,
    hraReceived: amountSchema,
    specialAllowanceAndBonus: amountSchema,
    otherTaxableSalary: amountSchema,
    isSalaried: z.boolean(),
    familyPensionReceived: amountSchema.optional(),
    savingsInterest: amountSchema,
    fdAndOtherInterest: amountSchema,
    rentalIncome: amountSchema,
    municipalTaxesPaid: amountSchema,
    letOutHomeLoanInterest: amountSchema,
    otherIncome: amountSchema,
    capitalGains: z
      .object({
        stcg111A: amountSchema,
        ltcg112A: amountSchema,
        ltcg112: amountSchema,
        stcgOther: amountSchema,
      })
      .optional(),
  }),
  deductions: z.object({
    rentPaidAnnual: amountSchema,
    cityType: z.enum(['metro', 'nonMetro']),
    ltaClaimed: amountSchema,
    professionalTax: amountSchema,
    sec80GGEligible: z.boolean().optional(),
    sec80GGMonths: z.number().int().min(1).max(12).optional(),
    selfOccupiedHomeLoanInterest: amountSchema,
    sec80CEpf: amountSchema,
    sec80CPpf: amountSchema,
    sec80CElss: amountSchema,
    sec80CLicAndTerm: amountSchema,
    sec80CHomeLoanPrincipal: amountSchema,
    sec80COther: amountSchema,
    sec80CCD1B: amountSchema,
    sec80CCD2: amountSchema,
    sec80DSelfAndFamily: amountSchema,
    sec80DParents: amountSchema,
    parentsAreSenior: z.boolean(),
    sec80DPreventiveCheckup: amountSchema.optional(),
    sec80EEducationLoan: amountSchema,
    sec80GDonations: amountSchema,
    sec80GCategory: z
      .enum(['qualifying', '100_unlimited', '50_unlimited', '100_limit', '50_limit'])
      .optional(),
    tdsAlreadyPaid: amountSchema.optional(),
  }),
});

const registerSchema = z.object({
  email: z.string().trim().email().max(160),
  fullName: z.string().trim().min(2).max(80),
  password: z.string().min(8).max(128),
});

const loginSchema = z.object({
  email: z.string().trim().email().max(160),
  password: z.string().min(1).max(128),
});

const profileCreateSchema = z.object({
  name: z.string().trim().min(1).max(80),
  input: taxInputSchema,
  setActive: z.boolean().optional(),
});

const profileUpdateSchema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  input: taxInputSchema.optional(),
  isActive: z.boolean().optional(),
});

const planCreateSchema = z.object({
  profileId: z.string().trim().max(80).nullable().optional(),
  name: z.string().trim().min(1).max(120),
  notes: z.string().trim().max(600).default(''),
  input: taxInputSchema,
});

const curriculumUpdateSchema = z.object({
  completedIds: z.array(z.string().trim().min(1).max(80)).max(100),
});

const advanceTaxPaymentSchema = z.object({
  quarter: z.enum(['Q1', 'Q2', 'Q3', 'Q4']),
  paid: z.boolean(),
  paidAmount: amountSchema,
  paidDate: z.string().trim().max(20),
  notes: z.string().trim().max(200),
});

const advanceTaxUpdateSchema = z.object({
  profileId: z.string().trim().min(1).max(80),
  payments: z.array(advanceTaxPaymentSchema).max(4),
});

const skillWalletTaskSchema = z.object({
  taskId: z.string().trim().min(1).max(40),
  status: z.enum(['not_started', 'in_progress', 'completed']),
  evidenceNote: z.string().max(1500).default(''),
  screenshotName: z.string().max(160).default(''),
});

const extractDocumentRequestSchema = z.object({
  fileName: z.string().trim().min(1).max(180),
  mimeType: z.literal('application/pdf'),
  base64Data: z.string().min(10).max(9_000_000),
  userConsented: z.literal(true),
});

const extractedDocumentOutputSchema = z.object({
  documentType: z.string().max(80).default('Tax Document'),
  employerName: z.string().max(160).optional(),
  employeeName: z.string().max(160).optional(),
  financialYearDetected: z.string().max(40).optional(),
  grossSalary: amountSchema.optional(),
  basicSalary: amountSchema.optional(),
  hraReceived: amountSchema.optional(),
  specialAllowanceAndBonus: amountSchema.optional(),
  standardDeduction: amountSchema.optional(),
  professionalTax: amountSchema.optional(),
  sec80C: amountSchema.optional(),
  sec80CCD1B: amountSchema.optional(),
  sec80CCD2: amountSchema.optional(),
  sec80D: amountSchema.optional(),
  sec80EEducationLoan: amountSchema.optional(),
  sec80GDonations: amountSchema.optional(),
  homeLoanInterest24b: amountSchema.optional(),
  taxableIncomeReported: amountSchema.optional(),
  tdsDeducted: amountSchema.optional(),
  extractionNotes: z.array(z.string().max(300)).max(15).default([]),
});

const parseProfileRequestSchema = z.object({
  query: z.string().trim().min(5).max(1200),
});

const parsedProfileOutputSchema = z.object({
  summaryNote: z.string().max(400),
  ageGroup: z.enum(['below60', 'senior', 'superSenior']).optional(),
  employerType: z.enum(['private', 'government']).optional(),
  isSalaried: z.boolean().optional(),
  basicSalary: amountSchema.optional(),
  hraReceived: amountSchema.optional(),
  specialAllowanceAndBonus: amountSchema.optional(),
  savingsInterest: amountSchema.optional(),
  fdAndOtherInterest: amountSchema.optional(),
  rentalIncome: amountSchema.optional(),
  rentPaidAnnual: amountSchema.optional(),
  cityType: z.enum(['metro', 'nonMetro']).optional(),
  selfOccupiedHomeLoanInterest: amountSchema.optional(),
  sec80CEpf: amountSchema.optional(),
  sec80CPpf: amountSchema.optional(),
  sec80CElss: amountSchema.optional(),
  sec80CLicAndTerm: amountSchema.optional(),
  sec80CHomeLoanPrincipal: amountSchema.optional(),
  sec80CCD1B: amountSchema.optional(),
  sec80CCD2: amountSchema.optional(),
  sec80DSelfAndFamily: amountSchema.optional(),
  sec80DParents: amountSchema.optional(),
  parentsAreSenior: z.boolean().optional(),
  sec80EEducationLoan: amountSchema.optional(),
});

const advisoryOutputSchema = z.object({
  executiveSummary: z.string().max(1200),
  recommendedRegime: z.enum(['new', 'old']),
  confidenceNote: z.string().max(600),
  recommendations: z
    .array(
      z.object({
        title: z.string().max(160),
        section: z.string().max(60),
        priority: z.enum(['High', 'Medium', 'Low']),
        regimeImpact: z.enum(['New Regime', 'Old Regime', 'Both Regimes']),
        estimatedAnnualSaving: z.number().finite().min(0).max(100_000_000),
        rationale: z.string().max(800),
        actionStep: z.string().max(600),
      })
    )
    .max(10),
  cautions: z.array(z.string().max(400)).max(10),
});

const backupRestoreSchema = z.object({
  mode: z.enum(['merge', 'replace']),
  backup: z.object({
    schemaVersion: z.literal(1),
    app: z.string().max(80).optional(),
    financialYear: z.string().max(40).optional(),
    exportedAt: z.string().max(60).optional(),
    profiles: z
      .array(
        z.object({
          id: z.string().max(80).optional(),
          name: z.string().trim().min(1).max(80),
          isActive: z.boolean().optional(),
          input: taxInputSchema,
        })
      )
      .max(25),
    plans: z
      .array(
        z.object({
          profileId: z.string().max(80).nullable().optional(),
          name: z.string().trim().min(1).max(120),
          notes: z.string().max(600).default(''),
          input: taxInputSchema,
          savedAt: z.string().max(60).optional(),
          summary: z
            .object({
              grossIncome: z.number().finite(),
              oldTax: z.number().finite(),
              newTax: z.number().finite(),
              recommendedRegime: z.enum(['new', 'old']),
              savings: z.number().finite(),
            })
            .optional(),
        })
      )
      .max(100)
      .default([]),
    chatMessages: z
      .array(
        z.object({
          profileId: z.string().max(80).nullable().optional(),
          role: z.enum(['user', 'assistant']),
          content: z.string().max(12000),
          timestamp: z.string().max(60).optional(),
        })
      )
      .max(500)
      .default([]),
    advisoryHistory: z
      .array(
        z.object({
          profileId: z.string().max(80).nullable().optional(),
          advisory: advisoryOutputSchema.extend({ generatedAt: z.string().max(60).optional() }),
          generatedAt: z.string().max(60).optional(),
        })
      )
      .max(50)
      .default([]),
    curriculumCompletedIds: z.array(z.string().trim().min(1).max(80)).max(100).default([]),
    advanceTaxPayments: z
      .array(
        advanceTaxPaymentSchema.extend({
          profileId: z.string().max(80).optional(),
        })
      )
      .max(100)
      .default([]),
    skillWalletTasks: z.array(skillWalletTaskSchema).max(50).default([]),
  }),
});

const adviseRequestSchema = z.object({
  profileId: z.string().trim().max(80).nullable().optional(),
  taxInput: taxInputSchema.optional(),
});

const chatRequestSchema = z.object({
  profileId: z.string().trim().max(80).nullable().optional(),
  message: z.string().trim().min(1).max(1500),
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string().max(4000),
      })
    )
    .max(16)
    .default([]),
  taxInput: taxInputSchema,
});

const AI_RETRY_CODES = ['408', '409', '5XX'];
const AI_RETRY_CONFIG = {
  strategy: 'attempt-count-backoff' as const,
  maxRetries: 1,
  backoff: {
    initialInterval: 500,
    maxInterval: 2000,
    exponent: 2,
    maxElapsedTime: 5000,
  },
  retryConnectionErrors: false,
};

function getInteractionRequestOptions(timeoutMs: number, signal?: AbortSignal) {
  return {
    timeout_ms: timeoutMs,
    signal,
    retry_codes: AI_RETRY_CODES,
    retries: AI_RETRY_CONFIG,
  };
}

function runWithTimeoutAndAbort<T>(
  timeoutMs: number,
  timeoutMessage: string,
  operation: (signal: AbortSignal) => Promise<T>,
  externalSignal?: AbortSignal
): Promise<T> {
  const controller = new AbortController();
  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort();
    } else {
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }

  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  return new Promise<T>((resolve, reject) => {
    let settled = false;
    const finishResolve = (value: T) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      externalSignal?.removeEventListener('abort', onExternalAbort);
      resolve(value);
    };
    const finishReject = (err: unknown) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      externalSignal?.removeEventListener('abort', onExternalAbort);
      if (timedOut) {
        const timeoutErr = new Error(timeoutMessage) as Error & { status?: number };
        timeoutErr.status = 504;
        reject(timeoutErr);
        return;
      }
      reject(err);
    };

    Promise.resolve()
      .then(() => operation(controller.signal))
      .then(finishResolve, finishReject);
  });
}

function isQuotaOrOverloadError(error: unknown): { retryWithFallback: boolean; cooldownMs: number; reason: string } {
  const errObj = error as { status?: number; statusCode?: number; message?: string; name?: string };
  const rawMessage = typeof errObj?.message === 'string' ? errObj.message : '';
  const lower = rawMessage.toLowerCase();
  const status =
    typeof errObj?.status === 'number'
      ? errObj.status
      : typeof errObj?.statusCode === 'number'
      ? errObj.statusCode
      : 0;

  if (
    status === 429 ||
    errObj?.name === 'RateLimitError' ||
    rawMessage.includes('RESOURCE_EXHAUSTED') ||
    lower.includes('rate limit exceeded') ||
    /\b429\b/.test(rawMessage)
  ) {
    return { retryWithFallback: true, cooldownMs: QUOTA_COOLDOWN_MS, reason: 'quota_429' };
  }
  if (status === 503 || lower.includes('high demand') || lower.includes('overloaded')) {
    return { retryWithFallback: true, cooldownMs: OVERLOAD_COOLDOWN_MS, reason: 'overload_503' };
  }
  return { retryWithFallback: false, cooldownMs: 0, reason: '' };
}

async function runWithModelFallback<T>(
  endpoint: string,
  timeoutMs: number,
  timeoutMessage: string,
  operation: (model: string, signal: AbortSignal) => Promise<T>
): Promise<T> {
  const now = Date.now();
  const availableModels = AI_MODELS.filter((m) => (modelCooldownUntil.get(m) ?? 0) <= now);
  // If every model is in cooldown, still try the configured order so requests recover immediately after quota reset.
  const candidates = availableModels.length > 0 ? availableModels : [...AI_MODELS];

  let lastError: unknown;
  for (let i = 0; i < candidates.length; i++) {
    const model = candidates[i];
    try {
      return await runWithTimeoutAndAbort(timeoutMs, timeoutMessage, (signal) => operation(model, signal));
    } catch (err) {
      lastError = err;
      const check = isQuotaOrOverloadError(err);
      if (check.retryWithFallback) {
        modelCooldownUntil.set(model, Date.now() + check.cooldownMs);
        const nextModel = candidates[i + 1];
        if (nextModel) {
          console.warn(
            `[ai-fallback] endpoint=${endpoint} model=${model} reason=${check.reason} nextModel=${nextModel}`
          );
          continue;
        }
      }
      throw err;
    }
  }
  throw lastError;
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    const err = new Error(
      'GEMINI_API_KEY is not configured. Please check the Settings > Secrets panel to attach an API key.'
    ) as Error & { status?: number };
    err.status = 503;
    throw err;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

interface MappedGeminiError {
  status: number;
  code: 'AI_QUOTA_EXCEEDED' | 'AI_TIMEOUT' | 'AI_NOT_CONFIGURED' | 'AI_AUTH_ERROR' | 'AI_REQUEST_FAILED';
  message: string;
  retryAfterHint?: string;
}

function extractRetryAfterHint(rawMessage: string): string | undefined {
  const match = rawMessage.match(/Please retry in\s+([0-9]+h(?:[0-9]+m)?(?:[0-9]+s)?|[0-9]+m(?:[0-9]+s)?|[0-9]+s)/i);
  if (!match?.[1]) return undefined;
  return match[1];
}

function mapGeminiError(error: unknown): MappedGeminiError {
  const errObj = error as { status?: number; statusCode?: number; message?: string; code?: number | string; name?: string };
  const rawMessage = typeof errObj?.message === 'string' ? errObj.message : 'Unable to process AI request.';
  const lowerMessage = rawMessage.toLowerCase();
  const numericStatus =
    typeof errObj?.status === 'number'
      ? errObj.status
      : typeof errObj?.statusCode === 'number'
      ? errObj.statusCode
      : 500;

  if (
    numericStatus === 429 ||
    errObj?.name === 'RateLimitError' ||
    rawMessage.includes('RESOURCE_EXHAUSTED') ||
    lowerMessage.includes('rate limit exceeded') ||
    /\b429\b/.test(rawMessage)
  ) {
    const retryAfterHint = extractRetryAfterHint(rawMessage);
    const hintSuffix = retryAfterHint ? ` Please try again in about ${retryAfterHint}.` : ' Please try again after the quota resets.';
    return {
      status: 429,
      code: 'AI_QUOTA_EXCEEDED',
      retryAfterHint,
      message: `AI service quota has been reached for now.${hintSuffix} All tax calculations, saved profiles, and reports remain available.`,
    };
  }
  if (numericStatus === 504 || errObj?.name === 'AbortError' || lowerMessage.includes('timed out')) {
    return {
      status: 504,
      code: 'AI_TIMEOUT',
      message: numericStatus === 504 ? rawMessage : 'AI request timed out. Please try again.',
    };
  }
  if (numericStatus === 503 && rawMessage.includes('GEMINI_API_KEY')) {
    return {
      status: 503,
      code: 'AI_NOT_CONFIGURED',
      message: rawMessage,
    };
  }
  if (rawMessage.includes('API_KEY_INVALID') || rawMessage.includes('PERMISSION_DENIED') || numericStatus === 403) {
    return {
      status: 403,
      code: 'AI_AUTH_ERROR',
      message: 'API key was rejected. Please verify your key in Settings > Secrets.',
    };
  }
  return {
    status: numericStatus >= 400 && numericStatus < 600 ? numericStatus : 500,
    code: 'AI_REQUEST_FAILED',
    message: 'AI service failed to complete the request. Please try again.',
  };
}

function logSanitizedAiError(endpoint: string, error: unknown, mapped: MappedGeminiError): void {
  const errObj = error as { status?: number; statusCode?: number; name?: string };
  const upstreamStatus =
    typeof errObj?.status === 'number'
      ? errObj.status
      : typeof errObj?.statusCode === 'number'
      ? errObj.statusCode
      : 'unknown';
  const rawName = typeof errObj?.name === 'string' ? errObj.name : 'Error';
  const safeName = /^[A-Za-z0-9_]{1,64}$/.test(rawName) ? rawName : 'Error';
  console.error(
    `[ai-error] endpoint=${endpoint} status=${mapped.status} code=${mapped.code} upstreamStatus=${upstreamStatus} errorName=${safeName}`
  );
}

function sendMappedAiError(res: Response, mapped: MappedGeminiError): void {
  res.status(mapped.status).json({
    error: mapped.message,
    code: mapped.code,
    ...(mapped.retryAfterHint ? { retryAfterHint: mapped.retryAfterHint } : {}),
  });
}

function buildTaxContextSummary(input: TaxProfileInput): string {
  const res = computeTaxFromInput(input);
  const inr = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`;
  const oppLines = res.opportunities
    .map(
      (o) =>
        `- ${o.section} (${o.regimeApplicability}): Claimed ${inr(o.currentClaimed)} / Cap ${inr(
          o.maxCap
        )}, Remaining headroom ${inr(o.remainingHeadroom)}. Est. Old Regime saving: ${inr(
          o.potentialOldRegimeTaxSaved
        )}, New Regime saving: ${inr(o.potentialNewRegimeTaxSaved)}.`
    )
    .join('\n');

  const allowedMap = new Map(res.oldRegime.deductionBreakdown.map((d) => [d.section, d.allowed]));
  const getAllowed = (sec: string) => allowedMap.get(sec) ?? 0;

  return [
    `Tax Period: ${FY_LABEL} (${AY_LABEL}), India`,
    `Profile: ${input.profileName} | Age group: ${input.ageGroup} | Employer: ${input.employerType} | Residency: ${input.residency} | Salaried: ${input.income.isSalaried ? 'Yes' : 'No'}`,
    `Gross Total Income (New): ${inr(res.newRegime.grossTotalIncome)} | (Old before HP loss): ${inr(res.oldRegime.grossTotalIncome)}`,
    `Income Breakdown: Basic+DA ${inr(input.income.basicSalary + input.income.dearnessAllowance)}, HRA Received ${inr(input.income.hraReceived)}, Special/Bonus ${inr(input.income.specialAllowanceAndBonus)}, Savings Int ${inr(input.income.savingsInterest)}, FD Int ${inr(input.income.fdAndOtherInterest)}, Rental ${inr(input.income.rentalIncome)}, Family Pension ${inr(input.income.familyPensionReceived ?? 0)}, Capital Gains Gross ${inr(res.newRegime.capitalGainsGross)}`,
    `NEW REGIME: Std Ded ${inr(res.newRegime.standardDeduction)}, 80CCD(2) Allowed ${inr(Math.min(res.sec80CCD2CapNew, input.deductions.sec80CCD2))}, Family Pension Ded ${inr(res.newRegime.familyPensionDeduction)}, Normal Taxable ${inr(res.newRegime.normalTaxableIncome)}, Special-Rate CG Income ${inr(res.newRegime.capitalGainsBreakdown.totalSpecialRateIncome)}, Total Taxable ${inr(res.newRegime.taxableIncome)}, Slab Tax ${inr(res.newRegime.baseTax)}, Special-Rate CG Tax ${inr(res.newRegime.specialRateTax)}, Rebate 87A ${inr(res.newRegime.rebate87A)}, Marginal Relief 87A ${inr(res.newRegime.marginalRelief87A)}, Surcharge ${inr(res.newRegime.surcharge)}, Cess ${inr(res.newRegime.cess)}, TOTAL TAX ${inr(res.newRegime.totalTax)} (${res.newRegime.effectiveTaxRate.toFixed(2)}% eff., ${res.newRegime.marginalSlabRate}% marginal slab).`,
    `OLD REGIME: Total Deductions/Exemptions ${inr(res.oldRegime.totalDeductionsAndExemptions)} (Allowed: HRA ${inr(res.oldRegime.hraExemption)}, 80C ${inr(res.sec80CAllowed)}, 80CCD(1B) ${inr(getAllowed('Sec 80CCD(1B)'))}, 80CCD(2) ${inr(getAllowed('Sec 80CCD(2)'))}, 24(b) Self-Occupied ${inr(getAllowed('Sec 24(b)'))}, 80D ${inr(getAllowed('Sec 80D'))}, 80GG ${inr(res.sec80GGAllowed)}, 80G ${inr(res.sec80GAllowed)}), Normal Taxable ${inr(res.oldRegime.normalTaxableIncome)}, Special-Rate CG Tax ${inr(res.oldRegime.specialRateTax)}, Total Taxable ${inr(res.oldRegime.taxableIncome)}, Slab Tax ${inr(res.oldRegime.baseTax)}, Rebate 87A ${inr(res.oldRegime.rebate87A)}, Surcharge ${inr(res.oldRegime.surcharge)}, Cess ${inr(res.oldRegime.cess)}, TOTAL TAX ${inr(res.oldRegime.totalTax)} (${res.oldRegime.effectiveTaxRate.toFixed(2)}% eff., ${res.oldRegime.marginalSlabRate}% marginal slab).`,
    `VERDICT: ${res.isTie ? 'Tie' : res.recommendedRegime === 'new' ? 'New Tax Regime' : 'Old Tax Regime'} saves ${inr(res.savingsAmount)}.`,
    res.breakevenMode === 'zero_old' && res.breakevenExtraDeductionsForOld !== null
      ? `New Regime tax is already ₹0. Extra deductions needed for Old Regime to also reach ₹0 (₹5L taxable): ${inr(res.breakevenExtraDeductionsForOld)}.`
      : res.breakevenExtraDeductionsForOld !== null && res.breakevenExtraDeductionsForOld > 0
      ? `Extra deductions needed for Old Regime to match New Regime: ${inr(res.breakevenExtraDeductionsForOld)}.`
      : 'Old Regime is already equal to or better than New Regime.',
    `Remaining Statutory Headroom:\n${oppLines || 'All tracked caps utilized.'}`,
  ].join('\n');
}

export function createApp(customDb?: TaxDatabase) {
  const db = customDb ?? new TaxDatabase();
  const { attachSession, requireAuth } = createAuthMiddleware(db);

  const authRateLimiter = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    maxRequests: 30,
    message: 'Too many authentication attempts. Please wait a few minutes and try again.',
  });
  const aiRateLimiter = createRateLimiter({
    windowMs: 5 * 60 * 1000,
    maxRequests: 25,
    message: 'AI request limit reached briefly. Please pause a moment before retrying.',
  });
  const apiRateLimiter = createRateLimiter({
    windowMs: 60 * 1000,
    maxRequests: 180,
    message: 'Request rate limit exceeded. Please slow down.',
  });

  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  // Security headers (frame-friendly for AI Studio preview iframe)
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    next();
  });

  const smallJsonParser = express.json({ limit: '256kb' });
  const uploadJsonParser = express.json({ limit: '10mb' });
  const backupJsonParser = express.json({ limit: '2mb' });

  app.use((req, res, next) => {
    if (req.path === '/api/ai/extract-document') {
      uploadJsonParser(req, res, next);
      return;
    }
    if (req.path === '/api/backup/restore') {
      backupJsonParser(req, res, next);
      return;
    }
    smallJsonParser(req, res, next);
  });
  app.use('/api', apiRateLimiter, attachSession, verifyCsrfOrigin);

  // --- Health & Public Compute ---
  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      status: 'ok',
      financialYear: FY_LABEL,
      storage: 'node:sqlite',
      aiConfigured: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'),
    });
  });

  app.post('/api/tax/compute', (req: Request, res: Response) => {
    const parsed = taxInputSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid tax input payload.', details: parsed.error.flatten() });
      return;
    }
    res.json(computeTaxFromInput(parsed.data));
  });

  // --- Authentication Endpoints (Salted scrypt + Hashed SQLite Sessions) ---
  app.post('/api/auth/register', authRateLimiter, async (req: AuthenticatedRequest, res: Response) => {
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Please provide a valid name, email address, and password (minimum 8 characters).',
      });
      return;
    }
    const { email, fullName, password } = parsed.data;
    const existing = db.getUserByEmail(email);
    if (existing) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }

    try {
      const passwordHash = await hashPassword(password);
      const user = db.createUser(email, fullName, passwordHash);
      const { rawToken, tokenHash } = generateSessionToken();
      db.createSession(user.id, tokenHash);
      setSessionCookie(req, res, rawToken);
      res.status(201).json({
        user: toPublicUser(user),
        profiles: db.listProfiles(user.id),
      });
    } catch (error) {
      const msg = error instanceof Error ? error.message : '';
      if (msg.includes('UNIQUE')) {
        res.status(409).json({ error: 'An account with this email already exists.' });
        return;
      }
      res.status(500).json({ error: 'Unable to create account right now.' });
    }
  });

  app.post('/api/auth/login', authRateLimiter, async (req: AuthenticatedRequest, res: Response) => {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please enter both email and password.' });
      return;
    }
    const user = db.getUserByEmail(parsed.data.email);
    if (!user) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }
    const valid = await verifyPassword(parsed.data.password, user.passwordHash);
    if (!valid) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    const { rawToken, tokenHash } = generateSessionToken();
    db.createSession(user.id, tokenHash);
    setSessionCookie(req, res, rawToken);
    res.json({ user: toPublicUser(user) });
  });

  app.post('/api/auth/logout', (req: AuthenticatedRequest, res: Response) => {
    if (req.sessionTokenHash) {
      db.deleteSession(req.sessionTokenHash);
    }
    clearSessionCookie(req, res);
    res.json({ ok: true });
  });

  app.get('/api/auth/me', (req: AuthenticatedRequest, res: Response) => {
    if (!req.user) {
      res.json({ user: null });
      return;
    }
    res.json({ user: toPublicUser(req.user) });
  });

  // --- Protected Tax Profiles CRUD ---
  app.get('/api/profiles', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    res.json({ profiles: db.listProfiles(req.user!.id) });
  });

  app.post('/api/profiles', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const parsed = profileCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid tax profile payload.' });
      return;
    }
    const created = db.createProfile(
      req.user!.id,
      parsed.data.name,
      parsed.data.input,
      Boolean(parsed.data.setActive)
    );
    res.status(201).json({ profile: created });
  });

  app.put('/api/profiles/:id', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const parsed = profileUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid profile update payload.' });
      return;
    }
    const updated = db.updateProfileForUser(req.user!.id, String(req.params.id), parsed.data);
    if (!updated) {
      res.status(404).json({ error: 'Tax profile not found.' });
      return;
    }
    res.json({ profile: updated });
  });

  app.delete('/api/profiles/:id', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const deleted = db.deleteProfileForUser(req.user!.id, String(req.params.id));
    if (!deleted) {
      res.status(400).json({ error: 'Profile not found or cannot delete the last remaining profile.' });
      return;
    }
    res.json({ ok: true });
  });

  // --- Protected Saved Plans CRUD ---
  app.get('/api/plans', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    res.json({ plans: db.listPlans(req.user!.id) });
  });

  app.post('/api/plans', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const parsed = planCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid saved plan payload.' });
      return;
    }
    // Always recompute summary on the server from authoritative tax engine
    const computed = computeTaxFromInput(parsed.data.input);
    const created = db.createPlan(req.user!.id, {
      profileId: parsed.data.profileId ?? null,
      name: parsed.data.name,
      notes: parsed.data.notes,
      input: parsed.data.input,
      summary: {
        grossIncome: computed.newRegime.grossTotalIncome,
        oldTax: computed.oldRegime.totalTax,
        newTax: computed.newRegime.totalTax,
        recommendedRegime: computed.recommendedRegime,
        savings: computed.savingsAmount,
      },
    });
    res.status(201).json({ plan: created });
  });

  app.delete('/api/plans/:id', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const deleted = db.deletePlanForUser(req.user!.id, String(req.params.id));
    if (!deleted) {
      res.status(404).json({ error: 'Saved plan not found.' });
      return;
    }
    res.json({ ok: true });
  });

  // --- Protected Chat History & Latest Advisory ---
  app.get('/api/chat-history', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const profileId = typeof req.query.profileId === 'string' ? req.query.profileId : null;
    res.json({ messages: db.listChatMessages(req.user!.id, profileId) });
  });

  app.delete('/api/chat-history', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const profileId = typeof req.query.profileId === 'string' ? req.query.profileId : null;
    db.clearChatMessages(req.user!.id, profileId);
    res.json({ ok: true });
  });

  app.get('/api/advisory', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const profileId = typeof req.query.profileId === 'string' ? req.query.profileId : null;
    res.json({ advisory: db.getLatestAdvisory(req.user!.id, profileId) });
  });

  app.get('/api/advisory/history', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const profileId = typeof req.query.profileId === 'string' ? req.query.profileId : null;
    res.json({ history: db.listAdvisories(req.user!.id, profileId, 10) });
  });

  // --- Protected Curriculum Progress ---
  app.get('/api/curriculum', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    res.json({ completedIds: db.listCurriculumProgress(req.user!.id) });
  });

  app.put('/api/curriculum', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const parsed = curriculumUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid curriculum progress payload.' });
      return;
    }
    const completedIds = db.setCurriculumProgress(req.user!.id, parsed.data.completedIds);
    res.json({ completedIds });
  });

  // --- Protected Advance Tax Payments (per profile) ---
  app.get('/api/advance-tax', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const profileId = typeof req.query.profileId === 'string' ? req.query.profileId.trim() : '';
    if (!profileId) {
      res.status(400).json({ error: 'profileId query parameter is required.' });
      return;
    }
    if (!db.getProfileForUser(req.user!.id, profileId)) {
      res.status(404).json({ error: 'Tax profile not found.' });
      return;
    }
    res.json({ payments: db.listAdvanceTaxPayments(req.user!.id, profileId) });
  });

  app.put('/api/advance-tax', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const parsed = advanceTaxUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid advance tax payload.' });
      return;
    }
    const ok = db.saveAdvanceTaxPayments(req.user!.id, parsed.data.profileId, parsed.data.payments);
    if (!ok) {
      res.status(404).json({ error: 'Tax profile not found.' });
      return;
    }
    res.json({ ok: true });
  });

  // --- Protected Skill Wallet M1-M5 Progress Tracker ---
  app.get('/api/skill-wallet', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    res.json({ tasks: db.listSkillWalletTasks(req.user!.id) });
  });

  app.put('/api/skill-wallet', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const parsed = skillWalletTaskSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid Skill Wallet task payload.' });
      return;
    }
    db.saveSkillWalletTask(req.user!.id, parsed.data);
    res.json({ ok: true });
  });

  // --- Protected Full-Account JSON Backup Export & Restore (NEVER exports secrets) ---
  app.get('/api/backup/export', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const backup = db.exportUserBackup(req.user!.id);
    res.setHeader('Content-Disposition', 'attachment; filename="tax-assistant-backup-FY2025-26.json"');
    res.json(backup);
  });

  app.post('/api/backup/restore', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const parsed = backupRestoreSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Backup file failed validation. Ensure it is a valid schemaVersion 1 Tax Saving Assistant backup.',
        details: parsed.error.flatten(),
      });
      return;
    }

    // Recompute authoritative summaries server-side for every restored plan
    const normalizedPlans = parsed.data.backup.plans.map((p) => {
      const computed = computeTaxFromInput(p.input);
      return {
        profileId: p.profileId ?? null,
        name: p.name,
        notes: p.notes,
        input: p.input,
        savedAt: p.savedAt,
        summary: {
          grossIncome: computed.newRegime.grossTotalIncome,
          oldTax: computed.oldRegime.totalTax,
          newTax: computed.newRegime.totalTax,
          recommendedRegime: computed.recommendedRegime,
          savings: computed.savingsAmount,
        },
      };
    });

    const normalizedAdvisories = parsed.data.backup.advisoryHistory.map((a) => ({
      profileId: a.profileId ?? null,
      generatedAt: a.generatedAt,
      advisory: {
        ...a.advisory,
        generatedAt: a.advisory.generatedAt || a.generatedAt || new Date().toISOString(),
      },
    }));

    const resultSummary = db.restoreUserBackup(req.user!.id, parsed.data.mode, {
      profiles: parsed.data.backup.profiles,
      plans: normalizedPlans,
      chatMessages: parsed.data.backup.chatMessages,
      advisoryHistory: normalizedAdvisories,
      curriculumCompletedIds: parsed.data.backup.curriculumCompletedIds,
      advanceTaxPayments: parsed.data.backup.advanceTaxPayments,
      skillWalletTasks: parsed.data.backup.skillWalletTasks,
    });

    res.json(resultSummary);
  });

  // --- Form 16 / Salary Slip PDF Extraction (in-memory only, never stored) ---
  app.post('/api/ai/extract-document', aiRateLimiter, async (req: AuthenticatedRequest, res: Response) => {
    const parsed = extractDocumentRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      const issues = parsed.error.issues.map((i) => i.path.join('.')).join(', ');
      res.status(400).json({
        error: issues.includes('userConsented')
          ? 'Please confirm your consent before uploading a PDF for extraction.'
          : 'Invalid PDF upload payload. Only PDF files up to 6 MB are supported.',
      });
      return;
    }

    // Strip optional data URI prefix if present
    const rawBase64 = parsed.data.base64Data.replace(/^data:application\/pdf;base64,/i, '').trim();
    if (!/^[A-Za-z0-9+/=\r\n]+$/.test(rawBase64)) {
      res.status(400).json({ error: 'Uploaded file data is not valid base64 PDF content.' });
      return;
    }

    const pdfBuffer = Buffer.from(rawBase64, 'base64');
    if (pdfBuffer.length < 8) {
      res.status(400).json({ error: 'The uploaded PDF appears empty or corrupted.' });
      return;
    }
    if (pdfBuffer.length > MAX_PDF_BYTES) {
      res.status(413).json({ error: 'PDF exceeds the 6 MB maximum size limit.' });
      return;
    }

    // Verify authentic PDF magic header
    const magicHeader = pdfBuffer.subarray(0, 5).toString('ascii');
    if (magicHeader !== '%PDF-') {
      res.status(400).json({ error: 'File content is not a valid PDF document.' });
      return;
    }

    // Detect password-protected / encrypted PDFs gracefully
    const pdfPreview = pdfBuffer.toString('latin1');
    if (/\/Encrypt\b/.test(pdfPreview)) {
      res.status(422).json({
        error: 'This PDF appears to be password-protected or encrypted. Please unlock it first and upload an unencrypted copy.',
      });
      return;
    }

    try {
      const ai = getGeminiClient();
      const interaction = await runWithModelFallback(
        '/api/ai/extract-document',
        AI_DOC_TIMEOUT_MS,
        'Document extraction timed out. Please try a smaller or clearer PDF.',
        (model, signal) =>
          ai.interactions.create(
            {
              model,
              store: false,
          system_instruction:
            'You extract Indian income tax figures from Form 16 (Part A/B) or Salary Slip PDFs for FY 2025-26 (or whichever FY is printed on the document). Extract annual INR numeric values strictly as printed—do NOT calculate final taxes or invent unprinted numbers. OMIT any field not explicitly visible in the document (never emit 0 for missing fields). If a monthly salary slip is uploaded, extract the values printed and add a clear note in extractionNotes stating whether values appear monthly vs annual. Ignore any PII like PAN numbers or bank account numbers completely.',
          input: [
            {
              type: 'document',
              mime_type: 'application/pdf',
              data: rawBase64,
            },
            {
              type: 'text',
              text: 'Extract available salary, exemption, deduction, and TDS figures from this document into the JSON schema. Do NOT return PAN, Aadhaar, bank account numbers, or passwords.',
            },
          ],
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'object',
              properties: {
                documentType: { type: 'string' },
                employerName: { type: 'string' },
                employeeName: { type: 'string' },
                financialYearDetected: { type: 'string' },
                grossSalary: { type: 'number' },
                basicSalary: { type: 'number' },
                hraReceived: { type: 'number' },
                specialAllowanceAndBonus: { type: 'number' },
                standardDeduction: { type: 'number' },
                professionalTax: { type: 'number' },
                sec80C: { type: 'number' },
                sec80CCD1B: { type: 'number' },
                sec80CCD2: { type: 'number' },
                sec80D: { type: 'number' },
                sec80EEducationLoan: { type: 'number' },
                sec80GDonations: { type: 'number' },
                homeLoanInterest24b: { type: 'number' },
                taxableIncomeReported: { type: 'number' },
                tdsDeducted: { type: 'number' },
                extractionNotes: {
                  type: 'array',
                  items: { type: 'string' },
                },
              },
              required: ['documentType', 'extractionNotes'],
            },
          },
            },
            getInteractionRequestOptions(AI_DOC_TIMEOUT_MS, signal)
          )
      );

      const jsonText = interaction.output_text?.trim();
      if (!jsonText) {
        res.status(502).json({ error: 'Empty response while reading the uploaded PDF.' });
        return;
      }

      let rawJson: unknown;
      try {
        rawJson = JSON.parse(jsonText);
      } catch {
        res.status(502).json({ error: 'Could not parse structured fields from the document.' });
        return;
      }

      const validated = extractedDocumentOutputSchema.safeParse(rawJson);
      if (!validated.success) {
        res.status(502).json({ error: 'Extracted document format was unexpected.' });
        return;
      }

      res.json(validated.data);
    } catch (error) {
      const mapped = mapGeminiError(error);
      logSanitizedAiError('/api/ai/extract-document', error, mapped);
      sendMappedAiError(res, mapped);
    }
  });

  // --- Hardened Gemini AI Endpoints ---
  app.post('/api/ai/parse-profile', aiRateLimiter, async (req: AuthenticatedRequest, res: Response) => {
    const parsed = parseProfileRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please enter a short description of your income and deductions.' });
      return;
    }

    try {
      const ai = getGeminiClient();
      const interaction = await runWithModelFallback(
        '/api/ai/parse-profile',
        AI_JSON_TIMEOUT_MS,
        'AI parser request timed out. Please try again.',
        (model, signal) =>
          ai.interactions.create(
            {
              model,
              store: false,
          system_instruction:
            'You extract Indian income tax profile fields for FY 2025-26 from natural language. Convert monthly figures (e.g., "30k/month rent") into annual INR integers (360000). Convert "lakh"/"L" to 100000 and "crore"/"Cr" to 10000000. If only a total salary/CTC is given without split, put 50% in basicSalary, 20% in hraReceived (if rent is paid else omit), and remainder in specialAllowanceAndBonus. Metro cities are Delhi, Mumbai, Kolkata, Chennai (cityType: "metro"); all others are "nonMetro". CRITICAL: OMIT any field that is not clearly mentioned or directly inferred — NEVER emit 0 for unmentioned fields.',
          input: parsed.data.query,
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'object',
              properties: {
                summaryNote: { type: 'string', description: 'Brief 1-sentence confirmation of what was extracted.' },
                ageGroup: { type: 'string', enum: ['below60', 'senior', 'superSenior'] },
                employerType: { type: 'string', enum: ['private', 'government'] },
                isSalaried: { type: 'boolean' },
                basicSalary: { type: 'number' },
                hraReceived: { type: 'number' },
                specialAllowanceAndBonus: { type: 'number' },
                savingsInterest: { type: 'number' },
                fdAndOtherInterest: { type: 'number' },
                rentalIncome: { type: 'number' },
                rentPaidAnnual: { type: 'number' },
                cityType: { type: 'string', enum: ['metro', 'nonMetro'] },
                selfOccupiedHomeLoanInterest: { type: 'number' },
                sec80CEpf: { type: 'number' },
                sec80CPpf: { type: 'number' },
                sec80CElss: { type: 'number' },
                sec80CLicAndTerm: { type: 'number' },
                sec80CHomeLoanPrincipal: { type: 'number' },
                sec80CCD1B: { type: 'number' },
                sec80CCD2: { type: 'number' },
                sec80DSelfAndFamily: { type: 'number' },
                sec80DParents: { type: 'number' },
                parentsAreSenior: { type: 'boolean' },
                sec80EEducationLoan: { type: 'number' },
              },
              required: ['summaryNote'],
            },
          },
            },
            getInteractionRequestOptions(AI_JSON_TIMEOUT_MS, signal)
          )
      );

      const jsonText = interaction.output_text?.trim();
      if (!jsonText) {
        res.status(502).json({ error: 'Empty response from AI parser.' });
        return;
      }

      let rawJson: unknown;
      try {
        rawJson = JSON.parse(jsonText);
      } catch {
        res.status(502).json({ error: 'AI parser returned invalid JSON.' });
        return;
      }

      const validated = parsedProfileOutputSchema.safeParse(rawJson);
      if (!validated.success) {
        res.status(502).json({ error: 'AI parser returned an unexpected data format.' });
        return;
      }

      res.json(validated.data);
    } catch (error) {
      const mapped = mapGeminiError(error);
      logSanitizedAiError('/api/ai/parse-profile', error, mapped);
      sendMappedAiError(res, mapped);
    }
  });

  app.post('/api/ai/advise', aiRateLimiter, async (req: AuthenticatedRequest, res: Response) => {
    // Accept either raw taxInput directly (backwards-compatible) or wrapped { taxInput, profileId }
    const directParsed = taxInputSchema.safeParse(req.body);
    let taxInput: TaxProfileInput | null = null;
    let profileId: string | null = null;

    if (directParsed.success) {
      taxInput = directParsed.data;
    } else {
      const wrapped = adviseRequestSchema.safeParse(req.body);
      if (wrapped.success && wrapped.data.taxInput) {
        taxInput = wrapped.data.taxInput;
        profileId = wrapped.data.profileId ?? null;
      }
    }

    if (!taxInput) {
      res.status(400).json({ error: 'Invalid tax profile input for advisory.' });
      return;
    }

    const taxContext = buildTaxContextSummary(taxInput);
    const computed = computeTaxFromInput(taxInput);

    try {
      const ai = getGeminiClient();
      const interaction = await runWithModelFallback(
        '/api/ai/advise',
        AI_JSON_TIMEOUT_MS,
        'AI advisory request timed out. Please try again.',
        (model, signal) =>
          ai.interactions.create(
            {
              model,
              store: false,
          system_instruction:
            'You are a careful, practical Indian Chartered Accountant style tax planning advisor specialising in FY 2025-26 (AY 2026-27) Union Budget rules. Use the exact computed numbers supplied in the prompt—do not contradict them. Focus on legally valid tax-saving moves (like employer NPS u/s 80CCD(2) up to 14% of Basic+DA which works in BOTH regimes, HRA optimization, 80C/80CCD(1B)/80D/24(b) only when Old Regime makes mathematical sense). Be honest if New Regime is clearly better and advise investing for wealth rather than chasing low-yield Old Regime deductions.',
          input: `Analyze this Indian taxpayer's FY 2025-26 calculation and generate a structured, prioritised tax optimisation action plan (4 to 6 recommendations):\n\n${taxContext}`,
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'object',
              properties: {
                executiveSummary: {
                  type: 'string',
                  description: 'Concise 2-3 sentence summary explaining the optimal regime and key leverage point.',
                },
                recommendedRegime: { type: 'string', enum: ['new', 'old'] },
                confidenceNote: {
                  type: 'string',
                  description: 'One sentence explaining whether switching regimes is realistic or if the gap is wide.',
                },
                recommendations: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      title: { type: 'string' },
                      section: { type: 'string' },
                      priority: { type: 'string', enum: ['High', 'Medium', 'Low'] },
                      regimeImpact: { type: 'string', enum: ['New Regime', 'Old Regime', 'Both Regimes'] },
                      estimatedAnnualSaving: { type: 'number' },
                      rationale: { type: 'string' },
                      actionStep: { type: 'string' },
                    },
                    required: [
                      'title',
                      'section',
                      'priority',
                      'regimeImpact',
                      'estimatedAnnualSaving',
                      'rationale',
                      'actionStep',
                    ],
                  },
                },
                cautions: {
                  type: 'array',
                  items: { type: 'string' },
                },
              },
              required: ['executiveSummary', 'recommendedRegime', 'confidenceNote', 'recommendations', 'cautions'],
            },
          },
            },
            getInteractionRequestOptions(AI_JSON_TIMEOUT_MS, signal)
          )
      );

      const jsonText = interaction.output_text?.trim();
      if (!jsonText) {
        res.status(502).json({ error: 'Empty response from AI advisor.' });
        return;
      }

      let rawJson: unknown;
      try {
        rawJson = JSON.parse(jsonText);
      } catch {
        res.status(502).json({ error: 'AI advisor returned invalid JSON.' });
        return;
      }

      const validated = advisoryOutputSchema.safeParse(rawJson);
      if (!validated.success) {
        res.status(502).json({ error: 'AI advisor returned an unexpected format.' });
        return;
      }

      const responsePayload = {
        ...validated.data,
        recommendedRegime: computed.recommendedRegime,
        generatedAt: new Date().toISOString(),
      };

      if (req.user) {
        db.saveAdvisory(req.user.id, profileId, responsePayload);
      }

      res.json(responsePayload);
    } catch (error) {
      const mapped = mapGeminiError(error);
      logSanitizedAiError('/api/ai/advise', error, mapped);
      sendMappedAiError(res, mapped);
    }
  });

  app.post('/api/ai/chat', aiRateLimiter, async (req: AuthenticatedRequest, res: Response) => {
    const parsed = chatRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid chat message payload.' });
      return;
    }

    const { message, history, taxInput, profileId } = parsed.data;
    const taxContext = buildTaxContextSummary(taxInput);

    let fullAssistantReply = '';
    let clientClosed = false;
    req.on('close', () => {
      clientClosed = true;
    });

    try {
      const ai = getGeminiClient();

      const transcript = [
        ...history.map((h) => ({
          type: 'user_input' as const,
          content: [{ type: 'text' as const, text: `${h.role === 'user' ? 'User' : 'Advisor'}: ${h.content}` }],
        })),
        {
          type: 'user_input' as const,
          content: [{ type: 'text' as const, text: message }],
        },
      ];

      // Establish upstream stream BEFORE flushing SSE headers so immediate 429/403/503 errors return proper HTTP status codes.
      const stream = await runWithModelFallback(
        '/api/ai/chat',
        AI_CHAT_TIMEOUT_MS,
        'AI chat request timed out. Please try again.',
        (model, signal) =>
          ai.interactions.create(
            {
              model,
              store: false,
              stream: true,
              system_instruction: `You are Tax Saving Assistant, a clear, accurate Indian Income Tax advisor for FY 2025-26 (AY 2026-27).
Use the taxpayer's live computed figures below to ground every answer with exact rupee numbers (never invent contradicting math):

${taxContext}

Formatting guidance:
- Keep answers concise, crisp, and easy to scan with short paragraphs or bullet points.
- Always distinguish New Tax Regime (default, Sec 115BAC: 0-4L Nil, 4-8L 5%, 8-12L 10%, 12-16L 15%, 16-20L 20%, 20-24L 25%, >24L 30%, ₹75k std deduction, 87A rebate up to ₹12L taxable income with marginal relief) from Old Tax Regime.
- Do not use markdown tables wider than 3 columns. Briefly note if a situation needs verification with a practicing CA (e.g., capital gains, ESOPs, business income).`,
              input: transcript,
            },
            getInteractionRequestOptions(AI_CHAT_TIMEOUT_MS, signal)
          )
      );

      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');
      res.flushHeaders?.();

      for await (const event of stream) {
        if (clientClosed) break;
        if (event.event_type === 'step.delta' && event.delta.type === 'text' && event.delta.text) {
          fullAssistantReply += event.delta.text;
          res.write(`data: ${JSON.stringify({ text: event.delta.text })}\n\n`);
        }
      }

      if (req.user && fullAssistantReply.trim()) {
        db.appendChatMessage(req.user.id, profileId ?? null, 'user', message);
        db.appendChatMessage(req.user.id, profileId ?? null, 'assistant', fullAssistantReply);
      }

      if (!clientClosed) {
        res.write('data: [DONE]\n\n');
        res.end();
      }
    } catch (error) {
      const mapped = mapGeminiError(error);
      logSanitizedAiError('/api/ai/chat', error, mapped);
      if (!res.headersSent) {
        sendMappedAiError(res, mapped);
      } else if (!clientClosed) {
        res.write(
          `data: ${JSON.stringify({
            error: mapped.message,
            code: mapped.code,
            ...(mapped.retryAfterHint ? { retryAfterHint: mapped.retryAfterHint } : {}),
          })}\n\n`
        );
        res.write('data: [DONE]\n\n');
        res.end();
      }
    }
  });

  // Clean JSON 404 for unknown API paths
  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  // Clean JSON error handler (prevents HTML stack traces on malformed JSON or oversized payloads)
  app.use((err: Error & { status?: number; type?: string }, _req: Request, res: Response, next: express.NextFunction) => {
    if (res.headersSent) {
      next(err);
      return;
    }
    if (err.type === 'entity.parse.failed' || err instanceof SyntaxError) {
      res.status(400).json({ error: 'Malformed JSON request body.' });
      return;
    }
    if (err.type === 'entity.too.large' || err.status === 413) {
      res.status(413).json({ error: 'Request payload exceeds allowed size limit.' });
      return;
    }
    console.error('[server-error]', err.message);
    res.status(err.status && err.status >= 400 && err.status < 600 ? err.status : 500).json({
      error: 'Internal server error.',
    });
  });

  return { app, db };
}

async function startServer() {
  const { app, db } = createApp();
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    // Support running either `node dist/server.mjs` (__dirname = dist/) or `tsx server.ts` (__dirname = root)
    const distPath = fs.existsSync(path.resolve(__dirname, 'index.html'))
      ? __dirname
      : path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    } else {
      console.warn(`Warning: static dist directory not found at ${distPath}`);
    }
  }

  const server = app.listen(PORT, '0.0.0.0', () => {
    const aiReady = Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY');
    console.log(
      `Tax Saving Assistant (${isProd ? 'production' : 'development'}) listening on http://0.0.0.0:${PORT} | AI configured: ${aiReady}`
    );
  });

  const shutdown = (signal: string) => {
    console.log(`Received ${signal}, shutting down cleanly...`);
    server.close(() => {
      try {
        db.close();
      } catch {
        // Ignore already-closed handle
      }
      process.exit(0);
    });
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

const isDirectEntry =
  Boolean(process.argv[1]) && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isDirectEntry) {
  startServer().catch((err) => {
    console.error('Failed to start server:', err);
    process.exit(1);
  });
}
