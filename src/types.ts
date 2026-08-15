/** Ordered pipeline stages. Index order is meaningful — it drives the funnel. */
export const PIPELINE = [
  'saved',
  'applied',
  'oa',
  'screen',
  'interview',
  'final',
  'offer',
] as const;

export type StageId = (typeof PIPELINE)[number];

/** Terminal states. An application sits in exactly one of these once it closes. */
export const TERMINALS = ['accepted', 'declined', 'rejected', 'withdrawn', 'ghosted'] as const;

export type TerminalId = (typeof TERMINALS)[number];

export type Status = StageId | TerminalId;

export interface StageEvent {
  id: string;
  status: Status;
  /** ISO date, YYYY-MM-DD */
  date: string;
  note?: string;
}

export type WorkMode = 'onsite' | 'hybrid' | 'remote';

export interface Application {
  id: string;
  company: string;
  role: string;
  location?: string;
  workMode?: WorkMode;
  /** Job posting URL */
  link?: string;
  /** Where you found it: LinkedIn, referral, careers page… */
  source?: string;
  /** Full job description text, pasted in */
  jd?: string;
  compensation?: string;
  /** FK into the files table */
  resumeId?: string;
  coverLetterId?: string;
  contact?: string;
  notes?: string;
  tags: string[];
  status: Status;
  /** ISO date you actually submitted, if you have */
  appliedAt?: string;
  events: StageEvent[];
  createdAt: string;
  updatedAt: string;
}

/**
 * File metadata. The bytes live in the SQLite file on the server and stream
 * through `/api/files/:id` on demand, so the client never holds them.
 */
export interface StoredFile {
  id: string;
  /** Human label, e.g. "Resume v3 — backend" */
  label: string;
  filename: string;
  mime: string;
  size: number;
  kind: 'resume' | 'cover';
  createdAt: string;
}
