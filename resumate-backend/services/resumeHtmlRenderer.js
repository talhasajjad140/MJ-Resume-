/**
 * Local resume HTML for each template in config/puppeteerTemplates.js.
 */

const { getTemplateById, DEFAULT_PUPPETEER_TEMPLATE } = require('../config/puppeteerTemplates');

const esc = (value) => String(value ?? '')
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')
  .replace(/'/g, '&#039;');

const THEMES = {
  atlas: {
    font: '"Segoe UI", Helvetica, Arial, sans-serif',
    color: '#161616',
    accent: '#161616',
    muted: '#4b4b4b',
    rule: '1px solid #161616',
    align: 'left',
    size: '13px',
    h1: '28px',
    h1Weight: '700',
    section: 'uppercase',
    tracking: '0.14em',
    pad: '36px 42px',
  },
  meridian: {
    font: 'Georgia, "Times New Roman", serif',
    color: '#1c1917',
    accent: '#0b1f3a',
    muted: '#3f4c5a',
    rule: '2px solid #0b1f3a',
    align: 'center',
    size: '13.5px',
    h1: '32px',
    h1Weight: '600',
    section: 'uppercase',
    tracking: '0.16em',
    pad: '40px 48px',
  },
  slate: {
    font: '"Segoe UI", Helvetica, Arial, sans-serif',
    color: '#1e293b',
    accent: '#5b6b7c',
    muted: '#64748b',
    rule: '1px solid #d5dde6',
    align: 'left',
    size: '13.5px',
    h1: '30px',
    h1Weight: '650',
    section: 'uppercase',
    tracking: '0.12em',
    pad: '36px 42px',
  },
  ledger: {
    font: '"Segoe UI", Helvetica, Arial, sans-serif',
    color: '#1a1a1a',
    accent: '#1a1a1a',
    muted: '#555',
    rule: '1px solid #bbb',
    align: 'left',
    size: '11.5px',
    h1: '22px',
    h1Weight: '700',
    section: 'uppercase',
    tracking: '0.08em',
    pad: '24px 28px',
  },
  verdant: {
    font: 'Georgia, "Times New Roman", serif',
    color: '#20352a',
    accent: '#276749',
    muted: '#5b6f61',
    rule: '2px solid #a7cdb5',
    align: 'left',
    size: '13px',
    h1: '31px',
    h1Weight: '600',
    section: 'uppercase',
    tracking: '0.13em',
    pad: '40px 46px',
    extraCss: 'body { border-top: 8px solid #276749; } header { border-left: 4px solid #276749; padding-left: 18px; } h2 { display: inline-block; border: 0; border-left: 3px solid #276749; background: #edf6ef; padding: 5px 9px; } section { padding-left: 12px; }',
  },
  cobalt: {
    font: '"Segoe UI", Helvetica, Arial, sans-serif',
    color: '#1e293b',
    accent: '#2563eb',
    muted: '#64748b',
    rule: '1px solid #bfdbfe',
    align: 'left',
    size: '13px',
    h1: '30px',
    h1Weight: '700',
    section: 'uppercase',
    tracking: '0.11em',
    pad: '38px 44px',
    extraCss: `body { display: grid; grid-template-columns: minmax(0, 1.7fr) minmax(170px, .9fr); grid-template-areas: "head head" "summary summary" "experience education" "experience projects" "experience skills"; align-content: start; column-gap: 30px; max-width: none; margin: 30px 38px; padding: 0; border-top: 0; }
      body > header { grid-area: head; margin: 0 0 22px; padding: 25px 28px; border-radius: 8px; background: #193b70; color: #fff; text-align: left; }
      body > header .title, body > header .contact { color: #e0eaff; }
      body > .resume-summary { grid-area: summary; margin-bottom: 8px; border-left: 4px solid #2563eb; padding: 4px 0 4px 14px; }
      .section-experience { grid-area: experience; }
      .section-education { grid-area: education; }
      .section-projects { grid-area: projects; }
      .section-skills { grid-area: skills; }
      .section-education, .section-projects, .section-skills { border-radius: 7px; background: #eff6ff; padding: 12px 14px; }
      .section-education h2, .section-projects h2, .section-skills h2 { border-bottom: 0; border-left: 3px solid #2563eb; padding-left: 8px; }`,
  },
  editorial: {
    font: 'Georgia, "Times New Roman", serif',
    color: '#292524',
    accent: '#b4533c',
    muted: '#78716c',
    rule: '1px solid #e7cfc5',
    align: 'center',
    size: '13px',
    h1: '34px',
    h1Weight: '600',
    section: 'uppercase',
    tracking: '0.18em',
    pad: '42px 50px',
    extraCss: 'body { background: #fffdf9; border-top: 3px double #b4533c; } header { border-bottom: 1px solid #e7cfc5; padding: 16px 0 20px; } header h1 { font-size: 39px; font-weight: 400; letter-spacing: 0.015em; } body { counter-reset: resume-section; } section h2 { counter-increment: resume-section; } section h2::before { content: "0" counter(resume-section) " / "; color: #b4533c; font-size: 10px; letter-spacing: 0.04em; }',
  },
  modern: {
    font: '"Segoe UI", Helvetica, Arial, sans-serif',
    color: '#123',
    accent: '#0f766e',
    muted: '#3d5a57',
    rule: '2px solid #0f766e',
    align: 'left',
    size: '13.5px',
    h1: '30px',
    h1Weight: '700',
    section: 'none',
    tracking: '0.04em',
    pad: '36px 42px',
  },
  classic: {
    font: 'Georgia, "Times New Roman", serif',
    color: '#222',
    accent: '#222',
    muted: '#444',
    rule: '1px solid #222',
    align: 'center',
    size: '13px',
    h1: '28px',
    h1Weight: '600',
    section: 'uppercase',
    tracking: '0.18em',
    pad: '40px 48px',
  },
  professional: {
    font: 'Calibri, "Segoe UI", sans-serif',
    color: '#222',
    accent: '#333',
    muted: '#555',
    rule: '1px solid #ccc',
    align: 'left',
    size: '13.5px',
    h1: '26px',
    h1Weight: '600',
    section: 'none',
    tracking: '0.02em',
    pad: '36px 42px',
  },
  sleek: {
    font: '"Segoe UI", Helvetica, Arial, sans-serif',
    color: '#111',
    accent: '#1d4ed8',
    muted: '#334155',
    rule: '3px solid #1d4ed8',
    align: 'left',
    size: '13.5px',
    h1: '30px',
    h1Weight: '700',
    section: 'uppercase',
    tracking: '0.1em',
    pad: '36px 42px',
  },
  'elegant-red': {
    font: 'Georgia, "Times New Roman", serif',
    color: '#1c1917',
    accent: '#9f1239',
    muted: '#57534e',
    rule: '1px solid #9f1239',
    align: 'left',
    size: '13.5px',
    h1: '30px',
    h1Weight: '600',
    section: 'uppercase',
    tracking: '0.14em',
    pad: '40px 46px',
  },
  'black-condensed': {
    font: '"Arial Narrow", "Segoe UI", Arial, sans-serif',
    color: '#111',
    accent: '#a16207',
    muted: '#444',
    rule: '2px solid #111',
    align: 'left',
    size: '12.5px',
    h1: '26px',
    h1Weight: '700',
    section: 'uppercase',
    tracking: '0.2em',
    pad: '28px 34px',
  },
};

function renderResumeHtml(resumeData, templateId = DEFAULT_PUPPETEER_TEMPLATE) {
  if (!resumeData || typeof resumeData !== 'object') return '';

  const theme = THEMES[templateId] && getTemplateById(templateId)
    ? THEMES[templateId]
    : THEMES[DEFAULT_PUPPETEER_TEMPLATE];

  const {
    personalInfo = {},
    summary,
    experiences = [],
    education = [],
    projects = [],
    skills = {},
    targetJobTitle,
  } = resumeData;

  const contact = [personalInfo.email, personalInfo.phone, personalInfo.location, personalInfo.linkedin, personalInfo.github]
    .filter(Boolean)
    .map(esc)
    .join(' · ');

  const bullets = (items) => (Array.isArray(items) && items.length
    ? `<ul>${items.map((item) => `<li>${esc(item)}</li>`).join('')}</ul>`
    : '');

  const skillLines = Object.entries(skills)
    .filter(([, list]) => Array.isArray(list) && list.length > 0)
    .map(([category, list]) => {
      const label = category === 'aiDev' ? 'AI-assisted development' : category.charAt(0).toUpperCase() + category.slice(1);
      return `<p><strong>${esc(label)}:</strong> ${esc(list.join(', '))}</p>`;
    })
    .join('');

  const section = (title, inner) => (inner
    ? `<section class="section section-${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}"><h2>${esc(title)}</h2>${inner}</section>`
    : '');

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<title>${esc(personalInfo.fullName || 'Resume')}</title>
<style>
  body {
    font-family: ${theme.font};
    color: ${theme.color};
    font-size: ${theme.size};
    line-height: 1.45;
    max-width: 760px;
    margin: 0 auto;
    padding: ${theme.pad};
  }
  header { text-align: ${theme.align}; margin-bottom: 16px; }
  h1 { font-size: ${theme.h1}; font-weight: ${theme.h1Weight}; margin: 0 0 4px; letter-spacing: -0.02em; }
  .title { color: ${theme.accent}; font-size: 12px; letter-spacing: 0.08em; text-transform: uppercase; margin-bottom: 6px; }
  .contact { color: ${theme.muted}; font-size: 12px; }
  h2 {
    color: ${theme.accent};
    font-size: 12px;
    font-weight: 700;
    letter-spacing: ${theme.tracking};
    text-transform: ${theme.section};
    border-bottom: ${theme.rule};
    padding-bottom: 3px;
    margin: 18px 0 8px;
  }
  h3 { font-size: 14px; margin: 0; }
  .meta { color: ${theme.muted}; font-size: 12px; }
  .item { margin-bottom: 10px; }
  ul { margin: 4px 0 0; padding-left: 18px; }
  li { margin: 1px 0; }
  p { margin: 4px 0; }
  ${theme.extraCss || ''}
</style>
</head>
<body class="template-${esc(templateId)}">
  <header>
    <h1>${esc(personalInfo.fullName || 'Name')}</h1>
    ${targetJobTitle ? `<div class="title">${esc(targetJobTitle)}</div>` : ''}
    ${contact ? `<div class="contact">${contact}</div>` : ''}
  </header>
  ${summary ? `<p class="resume-summary">${esc(summary)}</p>` : ''}
  ${section('Experience', experiences.map((exp) => `
    <div class="item">
      <h3>${esc(exp.title || '')}${exp.company ? ` · ${esc(exp.company)}` : ''}</h3>
      <div class="meta">${esc([exp.startDate, exp.endDate || 'Present'].filter(Boolean).join(' – '))}${exp.location ? ` · ${esc(exp.location)}` : ''}</div>
      ${bullets(exp.highlights)}
    </div>`).join(''))}
  ${section('Education', education.map((edu) => `
    <div class="item">
      <h3>${esc(edu.degree || '')}</h3>
      <div class="meta">${esc(edu.school || '')}${edu.graduationYear ? ` · ${esc(edu.graduationYear)}` : ''}</div>
    </div>`).join(''))}
  ${section('Projects', projects.map((project) => `
    <div class="item">
      <h3>${esc(project.name || '')}</h3>
      ${project.description ? `<p>${esc(project.description)}</p>` : ''}
      ${Array.isArray(project.technologies) && project.technologies.length ? `<div class="meta">${esc(project.technologies.join(', '))}</div>` : ''}
      ${bullets(project.highlights)}
    </div>`).join(''))}
  ${section('Skills', skillLines)}
</body>
</html>`;
}

module.exports = { renderResumeHtml };
