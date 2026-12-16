// Backend resume template catalog (CommonJS).
// Keep in lockstep with resumate-frontend/config/puppeteerTemplates.js — the
// extension dropdown is fed from this file via /api/extension/templates, the
// web UI reads the frontend copy directly.
//
// Older template IDs (modern, classic, professional, sleek, elegant-red,
// black-condensed) are retired from the pickers but their files remain in the
// resume-generator service so historical applications still re-render.
const PUPPETEER_TEMPLATES = [
  {
    id: 'atlas',
    name: 'Atlas',
    description: 'Minimal and confident — near-black type, hierarchy by weight, hairline rules',
    category: 'professional'
  },
  {
    id: 'meridian',
    name: 'Meridian',
    description: 'Serif headings with a deep navy accent and a centered header — traditional but modern',
    category: 'professional'
  },
  {
    id: 'slate',
    name: 'Slate',
    description: 'Clean sans-serif with a muted blue-grey accent on headings',
    category: 'professional'
  },
  {
    id: 'ledger',
    name: 'Ledger',
    description: 'Space-efficient layout for long work histories — smaller type, tighter rhythm',
    category: 'professional'
  },
  {
    id: 'verdant',
    name: 'Verdant — Green Rail',
    description: 'Serif nameplate with a green side rule and shaded section labels',
    category: 'professional'
  },
  {
    id: 'cobalt',
    name: 'Cobalt — Two Column',
    description: 'Two-column layout with a blue name banner and shaded detail panels',
    category: 'professional'
  },
  {
    id: 'editorial',
    name: 'Editorial — Numbered Serif',
    description: 'Centered serif nameplate with numbered sections and warm paper tone',
    category: 'professional'
  },
  // Legacy generation — re-listed by request. They render fine, but note they
  // rely on system fonts (Arial/Calibri) the production container does not
  // ship, so their look varies by host; the current four embed their fonts.
  {
    id: 'modern',
    name: 'Modern (Legacy)',
    description: 'Original contemporary design with teal accents',
    category: 'legacy'
  },
  {
    id: 'classic',
    name: 'Classic (Legacy)',
    description: 'Traditional serif single-column format',
    category: 'legacy'
  },
  {
    id: 'professional',
    name: 'Professional (Legacy)',
    description: 'Minimal color accents, Calibri-based layout',
    category: 'legacy'
  },
  {
    id: 'sleek',
    name: 'Sleek Blue (Legacy)',
    description: 'Single-column design with blue and black accents',
    category: 'legacy'
  },
  {
    id: 'elegant-red',
    name: 'Elegant Red (Legacy)',
    description: 'One-column layout with red accent colors',
    category: 'legacy'
  },
  {
    id: 'black-condensed',
    name: 'Elegant Black (Legacy)',
    description: 'Condensed black styling with gold accents',
    category: 'legacy'
  }
];

// Helper function to get template by ID
const getTemplateById = (id) => {
  return PUPPETEER_TEMPLATES.find(template => template.id === id);
};

// Helper function to get templates by category
const getTemplatesByCategory = (category) => {
  return PUPPETEER_TEMPLATES.filter(template => template.category === category);
};

// Helper function to get available template IDs
const getAvailableTemplateIds = () => {
  return PUPPETEER_TEMPLATES.map(template => template.id);
};

// Default template
const DEFAULT_PUPPETEER_TEMPLATE = 'atlas';

// Cover-letter template paired with a resume template. Only the current
// generation has letter counterparts; legacy or unknown resume IDs pair with
// the default's letter so letters always render in a current design.
const LETTER_PAIRED_IDS = new Set(['atlas', 'meridian', 'slate', 'ledger']);
const letterTemplateFor = (resumeTemplateId) =>
  `letter-${LETTER_PAIRED_IDS.has(resumeTemplateId) ? resumeTemplateId : DEFAULT_PUPPETEER_TEMPLATE}`;

module.exports = {
  PUPPETEER_TEMPLATES,
  getTemplateById,
  getTemplatesByCategory,
  getAvailableTemplateIds,
  DEFAULT_PUPPETEER_TEMPLATE,
  letterTemplateFor
};

