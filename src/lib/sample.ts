import { bulkPutApplications, uid } from '../data';
import type { Application, StageEvent, Status } from '../types';

import { daysAgo as iso } from './date';

interface Spec {
  company: string;
  role: string;
  location: string;
  source: string;
  appliedDaysAgo: number;
  /** [status, days after applying] */
  path: [Status, number][];
  status: Status;
}

const SPECS: Spec[] = [
  { company: 'Stripe', role: 'Software Engineer, Payments', location: 'New York, NY', source: 'Referral', appliedDaysAgo: 84, path: [['oa', 4], ['screen', 11], ['interview', 20], ['rejected', 27]], status: 'rejected' },
  { company: 'Datadog', role: 'Backend Engineer', location: 'New York, NY', source: 'LinkedIn', appliedDaysAgo: 80, path: [['rejected', 9]], status: 'rejected' },
  { company: 'Figma', role: 'Product Engineer', location: 'San Francisco, CA', source: 'Careers page', appliedDaysAgo: 76, path: [['screen', 6], ['interview', 15], ['final', 26], ['offer', 34], ['declined', 40]], status: 'declined' },
  { company: 'Notion', role: 'Full-Stack Engineer', location: 'Remote', source: 'LinkedIn', appliedDaysAgo: 71, path: [], status: 'ghosted' },
  { company: 'Ramp', role: 'Software Engineer, New Grad', location: 'New York, NY', source: 'Referral', appliedDaysAgo: 66, path: [['oa', 3], ['rejected', 12]], status: 'rejected' },
  { company: 'Airtable', role: 'Software Engineer I', location: 'Remote', source: 'Handshake', appliedDaysAgo: 62, path: [['rejected', 21]], status: 'rejected' },
  { company: 'Duolingo', role: 'Backend Engineer', location: 'Pittsburgh, PA', source: 'Careers page', appliedDaysAgo: 58, path: [['oa', 5], ['screen', 14], ['rejected', 22]], status: 'rejected' },
  { company: 'Vercel', role: 'Frontend Engineer', location: 'Remote', source: 'Twitter', appliedDaysAgo: 51, path: [], status: 'ghosted' },
  { company: 'Anthropic', role: 'Member of Technical Staff', location: 'San Francisco, CA', source: 'Careers page', appliedDaysAgo: 47, path: [['screen', 9], ['interview', 19], ['final', 30]], status: 'final' },
  { company: 'Linear', role: 'Product Engineer', location: 'Remote', source: 'Referral', appliedDaysAgo: 44, path: [['screen', 7], ['interview', 16]], status: 'interview' },
  { company: 'Retool', role: 'Software Engineer', location: 'San Francisco, CA', source: 'LinkedIn', appliedDaysAgo: 40, path: [['oa', 6]], status: 'oa' },
  { company: 'Plaid', role: 'Backend Engineer', location: 'New York, NY', source: 'LinkedIn', appliedDaysAgo: 36, path: [['rejected', 14]], status: 'rejected' },
  { company: 'Scale AI', role: 'Software Engineer', location: 'San Francisco, CA', source: 'Careers page', appliedDaysAgo: 33, path: [['oa', 4], ['screen', 12]], status: 'screen' },
  { company: 'Mercury', role: 'Full-Stack Engineer', location: 'Remote', source: 'Referral', appliedDaysAgo: 29, path: [['screen', 8]], status: 'screen' },
  { company: 'Cloudflare', role: 'Systems Engineer', location: 'Austin, TX', source: 'LinkedIn', appliedDaysAgo: 26, path: [], status: 'applied' },
  { company: 'Databricks', role: 'Software Engineer', location: 'Seattle, WA', source: 'Handshake', appliedDaysAgo: 22, path: [['oa', 5]], status: 'oa' },
  { company: 'Discord', role: 'Product Engineer', location: 'Remote', source: 'LinkedIn', appliedDaysAgo: 19, path: [], status: 'applied' },
  { company: 'Rippling', role: 'Software Engineer', location: 'New York, NY', source: 'Careers page', appliedDaysAgo: 15, path: [], status: 'applied' },
  { company: 'Klaviyo', role: 'Backend Engineer', location: 'Boston, MA', source: 'LinkedIn', appliedDaysAgo: 12, path: [], status: 'applied' },
  { company: 'Asana', role: 'Software Engineer', location: 'San Francisco, CA', source: 'Careers page', appliedDaysAgo: 8, path: [], status: 'applied' },
  { company: 'Sentry', role: 'Frontend Engineer', location: 'Remote', source: 'Twitter', appliedDaysAgo: 5, path: [], status: 'applied' },
  { company: 'Grafana Labs', role: 'Software Engineer', location: 'Remote', source: 'LinkedIn', appliedDaysAgo: 2, path: [], status: 'applied' },
];

const SAVED = [
  { company: 'Shopify', role: 'Senior Backend Developer', location: 'Remote', source: 'LinkedIn' },
  { company: 'Cursor', role: 'Software Engineer', location: 'San Francisco, CA', source: 'Twitter' },
];

const JD_SNIPPET = (company: string, role: string) =>
  `${company} is hiring a ${role}.\n\nWhat you'll do\n- Design, build, and ship services used by millions of people\n- Partner with product and design to turn ambiguous problems into shipped features\n- Own your work end to end, from proposal through rollout and on-call\n\nWhat we're looking for\n- 0-3 years of professional software engineering experience\n- Strong fundamentals in data structures, algorithms, and systems design\n- Experience with a typed language (TypeScript, Go, Java, or similar)\n- Clear written communication\n\nNice to have\n- Experience with distributed systems or high-throughput data pipelines\n- Open-source contributions`;

/** Fills an empty database with a realistic season of applications. */
export async function loadSampleData() {
  const now = new Date().toISOString();
  const apps: Application[] = [];

  for (const spec of SPECS) {
    const appliedAt = iso(spec.appliedDaysAgo);
    const events: StageEvent[] = [{ id: uid(), status: 'applied', date: appliedAt }];
    for (const [status, offset] of spec.path) {
      events.push({ id: uid(), status, date: iso(spec.appliedDaysAgo - offset) });
    }
    if (spec.status === 'ghosted') {
      events.push({ id: uid(), status: 'ghosted', date: iso(Math.max(0, spec.appliedDaysAgo - 45)) });
    }
    apps.push({
      id: uid(),
      company: spec.company,
      role: spec.role,
      location: spec.location,
      workMode: spec.location === 'Remote' ? 'remote' : 'onsite',
      source: spec.source,
      link: `https://jobs.example.com/${spec.company.toLowerCase().replace(/\s+/g, '-')}`,
      jd: JD_SNIPPET(spec.company, spec.role),
      compensation: '$140k - $180k',
      notes: spec.source === 'Referral' ? 'Referred by a friend on the team.' : '',
      tags: spec.location === 'Remote' ? ['remote'] : [],
      status: spec.status,
      appliedAt,
      events,
      createdAt: now,
      updatedAt: now,
    });
  }

  for (const s of SAVED) {
    apps.push({
      id: uid(),
      company: s.company,
      role: s.role,
      location: s.location,
      source: s.source,
      jd: JD_SNIPPET(s.company, s.role),
      tags: [],
      status: 'saved',
      events: [],
      createdAt: now,
      updatedAt: now,
    });
  }

  await bulkPutApplications(apps);
}
