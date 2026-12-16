/**
 * Pure logic for JD-driven resume generation.
 *
 * Everything here is a function of its inputs — no network, no database, no
 * clock beyond an injected "now". The model call lives in nvidiaRunner.js;
 * this file owns what the model is asked, what it is allowed to answer, and
 * how its answer is merged with the facts it must never touch.
 *
 * Division of labor (the product's actual shape, not a compliance fantasy):
 *   - The JD decides what the resume emphasizes. Bullet content and the skills
 *     list are written toward the JD, anchored to the candidate's real roles.
 *   - Identity, employers, titles, dates, education, and projects are fixed
 *     facts. They are merged in code, verbatim; the model never returns them.
 *   - The guardrail is defensibility: nothing on the page the candidate
 *     couldn't discuss for two minutes in a screening call.
 */

/** Words that mark resume-speak nobody actually writes about their own work.
 *  The prompt bans them; countStyleFlags() reports any that slip through so
 *  tone drift is visible in logs before clients notice it. */
const { sanitizeUnicode } = require('../../utils/sanitizeUnicode');

const AI_TELL_WORDS = [
  'spearheaded', 'leveraged', 'utilized', 'orchestrated', 'championed',
  'synergy', 'cutting-edge', 'state-of-the-art', 'seamless', 'seamlessly',
  'robust', 'passionate', 'results-driven', 'dynamic', 'innovative solutions',
  'drove innovation', 'best-in-class', 'world-class', 'game-changing',
  'delve', 'furthermore', 'moreover', 'meticulously',
];

/** Ceiling across all experience bullets, enforced in code after the merge. */
const MAX_TOTAL_HIGHLIGHTS = 24;

// ---------------------------------------------------------------------------
// Timeline — computed from the profile's real dates so the model anchors
// seniority and era claims to stated facts instead of re-deriving them.
// ---------------------------------------------------------------------------

const MONTHS = {
  jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5,
  jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11,
};

/**
 * Parse the date formats that appear in profile data: "MM/YYYY", "YYYY",
 * "Month YYYY", "YYYY-MM", and "Present"/"Current" (→ now).
 * @returns {Date|null} null when unparseable — callers treat that as unknown.
 */
function parseResumeDate(value, now = new Date()) {
  if (value instanceof Date) return value;
  if (typeof value !== 'string') return null;
  const raw = value.trim();
  if (!raw) return null;
  if (/^(present|current|now|ongoing)$/i.test(raw)) return now;

  let m = raw.match(/^(\d{1,2})\s*\/\s*(\d{4})$/);
  if (m) return new Date(Number(m[2]), Number(m[1]) - 1, 1);

  m = raw.match(/^(\d{4})-(\d{1,2})$/);
  if (m) return new Date(Number(m[1]), Number(m[2]) - 1, 1);

  m = raw.match(/^([a-z]+)\.?\s+(\d{4})$/i);
  if (m) {
    const month = MONTHS[m[1].slice(0, 3).toLowerCase()];
    if (month !== undefined) return new Date(Number(m[2]), month, 1);
  }

  m = raw.match(/^(\d{4})$/);
  if (m) return new Date(Number(m[1]), 0, 1);

  return null;
}

const yearsBetween = (a, b) => Math.max(0, (b - a) / (365.25 * 24 * 3600 * 1000));

/**
 * Compute the candidate's real timeline from profile experience dates.
 *
 * @returns {{totalYears: number|null, roles: Array<{index, title, company, startDate, endDate, years}>}}
 *   totalYears is the span from the earliest known start to the latest known
 *   end (career span, overlap-safe); null when no dates parse.
 */
function computeTimeline(profileData, now = new Date()) {
  const experiences = Array.isArray(profileData?.experiences) ? profileData.experiences : [];
  let earliest = null;
  let latest = null;

  const roles = experiences.map((exp, index) => {
    const start = parseResumeDate(exp.startDate, now);
    const end = parseResumeDate(exp.endDate, now) || (start ? now : null);
    if (start && (!earliest || start < earliest)) earliest = start;
    if (end && (!latest || end > latest)) latest = end;
    return {
      index,
      title: exp.title || '',
      company: exp.company || '',
      startDate: exp.startDate || '',
      endDate: exp.endDate || '',
      years: start && end ? Math.round(yearsBetween(start, end) * 10) / 10 : null,
    };
  });

  return {
    totalYears: earliest && latest ? Math.round(yearsBetween(earliest, latest) * 10) / 10 : null,
    roles,
  };
}

// ---------------------------------------------------------------------------
// Output contract — what the model is allowed to answer.
// ---------------------------------------------------------------------------

/**
 * JSON Schema for the model's structured output. Deliberately narrow: only the
 * tailored parts. No personalInfo, no education, no projects, no dates — the
 * schema itself is what makes touching those impossible.
 * (No min/max constraints: the structured-outputs API doesn't support them;
 * counts are guided in the prompt and capped in mergeResume.)
 */
const OUTPUT_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  // Property order is deliberate: structured outputs generate keys in schema
  // order, so the model analyzes the JD first (jdPriorities), then writes,
  // and polishes projects last. Putting projects first caused degenerate
  // outputs — the model was forced to polish before it had read anything.
  required: ['jdPriorities', 'targetJobTitle', 'summary', 'experiences', 'projects', 'skills'],
  properties: {
    jdPriorities: {
      type: 'array',
      items: { type: 'string' },
    },
    targetJobTitle: { type: 'string' },
    summary: { type: 'string' },
    experiences: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['index', 'highlights'],
        properties: {
          index: { type: 'integer' },
          highlights: { type: 'array', items: { type: 'string' } },
        },
      },
    },
    projects: {
      // Wording-level polish only: description, highlights, and typo-corrected
      // technology names. Which projects exist, their names, dates, and URLs
      // stay code-controlled — there is no field here to change them.
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['index', 'description', 'highlights', 'technologies'],
        properties: {
          index: { type: 'integer' },
          description: { type: 'string' },
          highlights: { type: 'array', items: { type: 'string' } },
          technologies: { type: 'array', items: { type: 'string' } },
        },
      },
    },
    skills: {
      type: 'object',
      additionalProperties: false,
      required: ['languages', 'frameworks', 'databases', 'tools', 'aiDev'],
      properties: {
        languages: { type: 'array', items: { type: 'string' } },
        frameworks: { type: 'array', items: { type: 'string' } },
        databases: { type: 'array', items: { type: 'string' } },
        tools: { type: 'array', items: { type: 'string' } },
        // Rendered as its own "AI-Assisted Development" line — see the
        // AI-ASSISTED ENGINEERING section of the system prompt.
        aiDev: { type: 'array', items: { type: 'string' } },
      },
    },
  },
};

// ---------------------------------------------------------------------------
// Prompt
// ---------------------------------------------------------------------------

const DEFAULT_SYSTEM_PROMPT = `You write resumes for a technical placement agency. Each resume presents a real candidate for one specific job description. The JD decides what the resume emphasizes; the candidate's real history is the frame it hangs on.

PROCESS
First read the JD and decide what it actually values — 3 to 6 priorities, ranked. Put them in jdPriorities. Every choice below follows from that ranking, not from a generic template.

WHAT IS FIXED AND WHAT IS YOURS
The candidate's identity, employers, job titles, dates, education, and projects are fixed facts handled outside this call. You write only: the target title, the summary, the bullets for each role, and the skills list.

Bullets, per role, based on what the profile gives you:
- Strong existing bullets: keep 60-70% of their substance, tighten the wording, steer the emphasis toward the JD.
- Sparse bullets: keep what is real, write the rest to fit the role and the JD.
- No bullets at all: write them from scratch for that role's title, company, era, and level.
Aim for 18-24 bullets total across all roles, weighted toward recent and JD-relevant roles. The current role gets 7-9 bullets of real depth, earlier substantial roles 5-7, and a short role from years ago might get three lines. Depth means more ground covered — different systems, decisions, and collaborations — never restating one bullet three ways.

THE DEFENSIBILITY RULE
Everything you write must survive a screening call: the candidate must be able to talk about any bullet for two minutes. Concretely:
- Scope matches seniority and duration. A one-year mid-level role did not "own platform architecture". Use the computed timeline you are given; do not re-derive it.
- Technology matches the era of the role. No Kubernetes in a 2013 job, no React before it existed.
- Each role's stack must be coherent — tools that would genuinely appear together on one team, not one of everything from the JD.
- Numbers are optional and modest. A believable "cut deploy time from around an hour to a few minutes" beats "improved efficiency by 87%". If the profile gives no numbers, qualitative impact is fine and often reads more honest.

PROJECTS
Projects are the candidate's real side work — polish them, do not reinvent them. For each project you are given: tighten the description into one or two proper sentences (fix casing, grammar, and run-ons; keep its meaning), correct obvious typos in technology names (e.g. "Reacta" → "React") without adding or removing technologies, and write 2-4 short highlights grounded in what the description and technologies imply — emphasizing whatever overlaps with the JD. Return a polished entry for EVERY project you are given — an empty projects array is only correct when there are no projects. Never invent a project, never claim scale or metrics the description does not support, and if a project is genuinely thin, two modest highlights beat four inflated ones.

SKILLS
Build the skills list from the JD and its surrounding ecosystem, merged with what the profile already lists. Rank by relevance to the JD. Size it naturally — a real engineer's list, not a keyword wall. Do not pad categories to hit a count.

AI-ASSISTED ENGINEERING — include on every resume, positioned as craft, not hype
These candidates work with AI development tooling as part of their normal workflow, and hiring teams increasingly screen for it. Weave it in exactly three places:
- The aiDev skills category: pick 3-5 tools that fit this candidate's stack from Claude Code, OpenAI Codex, Google Antigravity, Cursor, GitHub Copilot, MCP servers, and Obsidian (as an engineering knowledge base). Never list all of them.
- One bullet in the CURRENT role only, describing how agentic tooling fits their actual workflow on that role's real stack — drafting migrations, tests, or refactors with an agent and reviewing every line before it merges; wiring project context into agents via MCP; using an agent to explore an unfamiliar part of the codebase before changing it. Concrete and verifiable, like any other bullet.
- Optionally one low-key clause in the summary.
The era rule applies: agentic-tooling claims belong only in roles active 2023 or later — never in a role that ended before these tools existed. Tone is an engineer who treats agent output like any other code: reviewed, tested, owned. Never "vibe coding", never "10x", no productivity multipliers, no "AI-powered developer". The bullet should read like it was written by someone a skeptical staff engineer would trust with a production system.

VOICE — this must read like the engineer wrote it themselves
- Plain verbs: built, wrote, moved, fixed, cut, sped up, migrated, debugged, shipped, rewrote. Never: spearheaded, leveraged, utilized, orchestrated, championed, drove innovation, results-driven, passionate, dynamic, robust, seamless, cutting-edge.
- Specific beats impressive. "Moved image processing off the request path so uploads stopped timing out" beats "optimized system performance to enhance user experience".
- Vary the bullet shapes. Real people do not write every bullet as verb + object + ", resulting in" + outcome. Some bullets are short. Some explain a decision. Not every bullet needs an outcome clause — include a result only where it earns its place.
- Start bullets differently. Three bullets in a row opening with the same verb is a tell.
- Summary: 4-5 sentences, first person implied without "I". How an engineer would describe themselves to another engineer — direct, concrete, zero marketing.
- Write for the hiring engineer who will skim this in 30 seconds, not for HR software.

TARGET TITLE
Natural and seniority-appropriate. Never copy the posting title verbatim; strip company names, locations, and qualifiers like "Remote". Keep the technical core.`;

/**
 * Build the message layout for the API call, ordered for prompt caching:
 * static system prompt (cached) → per-candidate profile block (cached) →
 * per-request JD block (never cached). See nvidiaRunner for the call itself.
 */
function buildPrompt({ profileData, jobDescription, originalJobTitle, systemPrompt, now = new Date() }) {
  const timeline = computeTimeline(profileData, now);

  const timelineLines = timeline.roles
    .map((r) => `  [${r.index}] ${r.title || 'Unknown role'} at ${r.company || 'unknown'} — ${r.startDate || '?'} to ${r.endDate || 'present'}${r.years !== null ? ` (~${r.years} yrs)` : ''}`)
    .join('\n');

  const profileBlock = `CANDIDATE PROFILE (fixed facts — bullets and skills in it are raw material):
${JSON.stringify(stripProfileForPrompt(profileData))}

COMPUTED TIMELINE (authoritative — anchor seniority and era claims to this):
Total career span: ${timeline.totalYears !== null ? `~${timeline.totalYears} years` : 'unknown'}
Roles by index:
${timelineLines || '  (no experience entries)'}`;

  const jdBlock = `ORIGINAL JOB TITLE FROM POSTING: ${originalJobTitle || 'Not provided'}

JOB DESCRIPTION:
${String(jobDescription || '').slice(0, 12000)}`;

  return {
    system: [
      {
        type: 'text',
        text: systemPrompt || DEFAULT_SYSTEM_PROMPT,
        cache_control: { type: 'ephemeral', ttl: '1h' },
      },
    ],
    messages: [
      {
        role: 'user',
        content: [
          // sanitizeUnicode: profile data and JDs carry scraped text; a lone
          // surrogate (emoji cut by truncation) makes the request body invalid
          // JSON and the API rejects it with a 400.
          { type: 'text', text: sanitizeUnicode(profileBlock), cache_control: { type: 'ephemeral', ttl: '1h' } },
          { type: 'text', text: sanitizeUnicode(jdBlock) },
        ],
      },
    ],
  };
}

/**
 * The profile as the model sees it: everything relevant to writing, minus
 * fields it has no business reading (contact details). Projects are included
 * for wording-level polish; their names/dates/URLs still merge from the
 * profile because the output schema has no field for them.
 */
function stripProfileForPrompt(profileData) {
  if (!profileData || typeof profileData !== 'object') return {};
  const { personalInfo = {}, experiences = [], education = [], skills = {}, projects = [] } = profileData;
  return {
    projects: (Array.isArray(projects) ? projects : []).map((p, index) => ({
      index,
      name: p.name || '',
      description: p.description || '',
      technologies: Array.isArray(p.technologies) ? p.technologies : [],
      existingHighlights: (Array.isArray(p.highlights) ? p.highlights : []).filter((h) => typeof h === 'string' && h.trim()),
    })),
    // Name only — enough to write naturally; email/phone/links are merged in code.
    candidate: personalInfo.fullName || '',
    experiences: experiences.map((exp, index) => ({
      index,
      title: exp.title || '',
      company: exp.company || '',
      startDate: exp.startDate || '',
      endDate: exp.endDate || '',
      existingHighlights: Array.isArray(exp.highlights) ? exp.highlights : [],
      description: exp.description || undefined,
    })),
    education: education.map((edu) => ({ degree: edu.degree || '', school: edu.school || '' })),
    existingSkills: skills,
  };
}

// ---------------------------------------------------------------------------
// Merge — model output + fixed facts → the complete resumeData shape the
// routes, templates, and PDF service already consume.
// ---------------------------------------------------------------------------

const dedupe = (list) => {
  const seen = new Set();
  return (Array.isArray(list) ? list : [])
    .map((s) => (typeof s === 'string' ? s.trim() : ''))
    .filter((s) => {
      if (!s) return false;
      const key = s.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
};

/**
 * @param {Object} profileData the candidate's stored profile (source of facts)
 * @param {Object} modelOutput validated OUTPUT_SCHEMA-shaped object
 * @returns {Object} complete resumeData
 */
function mergeResume(profileData, modelOutput) {
  const personal = profileData?.personalInfo || {};
  const profileExperiences = Array.isArray(profileData?.experiences) ? profileData.experiences : [];
  const byIndex = new Map(
    (modelOutput.experiences || [])
      .filter((e) => e && Number.isInteger(e.index))
      .map((e) => [e.index, dedupe(e.highlights)])
  );

  // Facts verbatim; model supplies only the bullets. An experience the model
  // skipped keeps its original bullets rather than going blank.
  let experiences = profileExperiences.map((exp, index) => ({
    title: exp.title || '',
    company: exp.company || '',
    location: exp.location || '',
    startDate: exp.startDate || '',
    endDate: exp.endDate || 'Present',
    highlights: byIndex.get(index) || (Array.isArray(exp.highlights) ? exp.highlights : []),
  }));

  // Enforce the total-bullet ceiling in code: trim from the last (oldest)
  // roles first, never below one bullet per role that had any.
  let total = experiences.reduce((n, e) => n + e.highlights.length, 0);
  for (let i = experiences.length - 1; i >= 0 && total > MAX_TOTAL_HIGHLIGHTS; i--) {
    while (experiences[i].highlights.length > 1 && total > MAX_TOTAL_HIGHLIGHTS) {
      experiences[i].highlights.pop();
      total--;
    }
  }

  const resumeData = {
    targetJobTitle: (modelOutput.targetJobTitle || '').trim() || 'Professional',
    personalInfo: {
      fullName: personal.fullName || '',
      email: personal.email || '',
      phone: personal.phone || '',
      location: personal.location || '',
      linkedin: personal.linkedin || '',
      github: personal.github || '',
    },
    summary: (modelOutput.summary || '').trim(),
    experiences,
    education: (Array.isArray(profileData?.education) ? profileData.education : []).map((edu) => ({
      degree: edu.degree || '',
      school: edu.school || '',
      graduationYear: edu.graduationYear || '',
      gpa: edu.gpa || '',
    })),
    skills: {
      languages: dedupe(modelOutput.skills?.languages),
      frameworks: dedupe(modelOutput.skills?.frameworks),
      databases: dedupe(modelOutput.skills?.databases),
      tools: dedupe(modelOutput.skills?.tools),
      aiDev: dedupe(modelOutput.skills?.aiDev),
    },
  };

  // Projects: facts (name, dates, url, status) verbatim from the profile;
  // wording (description, highlights, typo-corrected technologies) from the
  // model when it polished the project, cleaned passthrough when it didn't.
  // Blank strings are always stripped — [""] renders as an empty bullet.
  if (Array.isArray(profileData?.projects) && profileData.projects.length > 0) {
    const polishByIndex = new Map(
      (modelOutput.projects || [])
        .filter((p) => p && Number.isInteger(p.index))
        .map((p) => [p.index, p])
    );

    resumeData.projects = profileData.projects.map((p, index) => {
      const polish = polishByIndex.get(index);
      const clean = { ...p };
      for (const key of ['highlights', 'bulletPoints', 'achievements', 'keyFeatures', 'technologies']) {
        if (Array.isArray(clean[key])) {
          clean[key] = clean[key].filter((s) => typeof s === 'string' && s.trim() !== '');
        }
      }
      if (!polish) return clean;
      return {
        ...clean,
        description: (polish.description || '').trim() || clean.description || '',
        highlights: dedupe(polish.highlights).slice(0, 4),
        technologies: dedupe(polish.technologies).length > 0 ? dedupe(polish.technologies) : clean.technologies,
      };
    });
  }

  return resumeData;
}

/**
 * Count banned resume-speak in the generated text. Purely observational —
 * logged so tone drift shows up in metrics, never used to mutate output
 * (mechanical word-swaps produce worse prose than the model wrote).
 */
function countStyleFlags(resumeData) {
  const text = [
    resumeData.summary,
    ...(resumeData.experiences || []).flatMap((e) => e.highlights || []),
    ...(resumeData.projects || []).flatMap((p) => [p.description || '', ...(p.highlights || [])]),
  ].join(' ').toLowerCase();

  return AI_TELL_WORDS.filter((word) => text.includes(word));
}

module.exports = {
  parseResumeDate,
  computeTimeline,
  buildPrompt,
  stripProfileForPrompt,
  mergeResume,
  countStyleFlags,
  OUTPUT_SCHEMA,
  DEFAULT_SYSTEM_PROMPT,
  MAX_TOTAL_HIGHLIGHTS,
  AI_TELL_WORDS,
};
