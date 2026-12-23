export type SkillTaskStatus = 'not_started' | 'in_progress' | 'completed';

export interface SkillWalletTaskState {
  taskId: string;
  status: SkillTaskStatus;
  evidenceNote: string;
  screenshotName: string;
  updatedAt?: string;
}

export interface SkillWalletTaskDefinition {
  id: string;
  number: number;
  title: string;
  guidance: string;
  targetView: 'overview' | 'calculator' | 'optimizer' | 'advisor' | 'reports' | 'whatif' | 'documents' | 'advancetax';
}

export interface SkillWalletMilestone {
  id: string;
  code: 'M1' | 'M2' | 'M3' | 'M4' | 'M5';
  title: string;
  summary: string;
  skills: string[];
  targetView: SkillWalletTaskDefinition['targetView'];
  ctaLabel: string;
  tasks: SkillWalletTaskDefinition[];
}

export const SKILL_WALLET_MILESTONES: SkillWalletMilestone[] = [
  {
    id: 'm1',
    code: 'M1',
    title: 'Environment Setup and Dependency Configuration',
    summary:
      'Set up the Python/Flask reference environment alongside the production Node.js app, configure server-side environment variables safely, and initialize SQLite storage.',
    skills: ['Python Environment', 'Environment Configuration', 'SQLite Initialization'],
    targetView: 'overview',
    ctaLabel: 'Open Overview',
    tasks: [
      {
        id: 'm1-t1',
        number: 1,
        title: 'Python Environment and Package Installation',
        guidance: 'Verify Python 3 environment, flask_reference/requirements.txt, and Node.js packages.',
        targetView: 'overview',
      },
      {
        id: 'm1-t2',
        number: 2,
        title: 'API Key Configuration and Environment Setup',
        guidance: 'Confirm GEMINI_API_KEY lives strictly in server-side environment secrets and never in client code.',
        targetView: 'advisor',
      },
      {
        id: 'm1-t3',
        number: 3,
        title: 'Application Startup and Database Initialisation',
        guidance: 'Verify server startup, /api/health response, and SQLite schema creation.',
        targetView: 'reports',
      },
    ],
  },
  {
    id: 'm2',
    code: 'M2',
    title: 'Backend Route and Tax Engine Development',
    summary:
      'Implement deterministic FY 2025–26 tax calculation logic, verify the Flask reference API routes, and deliver structured recommendations and downloadable reports.',
    skills: ['Tax Calculation Engine', 'Flask API Routes', 'Report Generation'],
    targetView: 'calculator',
    ctaLabel: 'Open Calculator',
    tasks: [
      {
        id: 'm2-t4',
        number: 4,
        title: 'Tax Calculation Engine Implementation',
        guidance: 'Document Old vs New regime slabs, Sec 87A rebate, marginal relief, capital gains, and deduction caps.',
        targetView: 'calculator',
      },
      {
        id: 'm2-t5',
        number: 5,
        title: 'Flask API Route Implementation',
        guidance: 'Verify standalone flask_reference/app.py routes, validation, and SQLite CRUD operations.',
        targetView: 'reports',
      },
      {
        id: 'm2-t6',
        number: 6,
        title: 'Tax Recommendation and Report Generation',
        guidance: 'Verify Optimizer suggestions, CSV export, JSON backup, and printable A4 PDF statement.',
        targetView: 'optimizer',
      },
    ],
  },
  {
    id: 'm3',
    code: 'M3',
    title: 'Authentication and Database Management',
    summary:
      'Secure user data with embedded server-side SQLite, salted scrypt password hashing, hashed session tokens, and strict user and profile-level access protection.',
    skills: ['SQLite Database', 'User Authentication', 'Session Security'],
    targetView: 'reports',
    ctaLabel: 'Open Plans & Backup',
    tasks: [
      {
        id: 'm3-t7',
        number: 7,
        title: 'SQLite Database Implementation',
        guidance: 'Inspect relational tables, foreign keys, WAL mode, and parameterized SQL queries.',
        targetView: 'reports',
      },
      {
        id: 'm3-t8',
        number: 8,
        title: 'User Authentication Implementation',
        guidance: 'Test account registration, login, salted scrypt hashing, and duplicate email checks.',
        targetView: 'overview',
      },
      {
        id: 'm3-t9',
        number: 9,
        title: 'Session Management and Access Protection',
        guidance: 'Verify HttpOnly session cookies, CSRF origin guard, and 401/404 ownership isolation.',
        targetView: 'reports',
      },
    ],
  },
  {
    id: 'm4',
    code: 'M4',
    title: 'Frontend Dashboard and AI Integration',
    summary:
      'Deliver a clean multi-view interface with authentication, live tax dashboards, What-If comparisons, Form 16 PDF review, and safe Markdown AI chat insights.',
    skills: ['Frontend Dashboard', 'AI Insights & Chat', 'UI/UX Engineering'],
    targetView: 'advisor',
    ctaLabel: 'Open AI Advisor',
    tasks: [
      {
        id: 'm4-t10',
        number: 10,
        title: 'Landing Page and Authentication Interface',
        guidance: 'Capture screenshots of Overview, Sign In / Sign Up modal, and Multi-Profile switcher.',
        targetView: 'overview',
      },
      {
        id: 'm4-t11',
        number: 11,
        title: 'Tax Planning Dashboard Development',
        guidance: 'Demonstrate Calculator, Optimizer, What-If Simulator, Advance Tax Calendar, and Charts.',
        targetView: 'whatif',
      },
      {
        id: 'm4-t12',
        number: 12,
        title: 'AI Insights and Chat Interface',
        guidance: 'Demonstrate structured advisory, stale banner, AbortController stop button, and Markdown chat.',
        targetView: 'advisor',
      },
    ],
  },
  {
    id: 'm5',
    code: 'M5',
    title: 'Testing, Validation and Deployment',
    summary:
      'Validate FY 2025–26 calculation accuracy with automated tests, test error handling edge cases, and confirm production build readiness.',
    skills: ['Automated Testing', 'Error Handling', 'Production Readiness'],
    targetView: 'advancetax',
    ctaLabel: 'Open Advance Tax',
    tasks: [
      {
        id: 'm5-t13',
        number: 13,
        title: 'Tax Engine Accuracy Validation',
        guidance: 'Run taxEngine.test.ts and document verified slab, rebate, HRA, 80D, and CG test cases.',
        targetView: 'calculator',
      },
      {
        id: 'm5-t14',
        number: 14,
        title: 'Functional and Error Handling Testing',
        guidance: 'Verify DB/auth tests, backup validation, encrypted PDF rejection, and graceful API error states.',
        targetView: 'documents',
      },
      {
        id: 'm5-t15',
        number: 15,
        title: 'Deployment Preparation and Production Configuration',
        guidance: 'Verify npm run build, tsc --noEmit lint pass, and server startup configuration.',
        targetView: 'reports',
      },
    ],
  },
];

export const TOTAL_SKILL_WALLET_TASKS = SKILL_WALLET_MILESTONES.reduce(
  (acc, m) => acc + m.tasks.length,
  0
);

// Preserve legacy export name for backwards compatibility
export type CurriculumModule = SkillWalletMilestone;
export const CURRICULUM_MODULES = SKILL_WALLET_MILESTONES;
