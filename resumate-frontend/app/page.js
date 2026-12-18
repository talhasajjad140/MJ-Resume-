'use client';

import { useEffect, useMemo, useRef, useState } from 'react';

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3013';
const SECTIONS = [
  { name: 'Personal details', subtitle: 'Add the contact information employers will use to reach you.' },
  { name: 'Professional summary', subtitle: 'Share the role you want and the job description to tailor your resume.' },
  { name: 'Work experience', subtitle: 'Show the roles and achievements that shaped your career.' },
  { name: 'Education', subtitle: 'Add the education that supports your experience.' },
  { name: 'Skills', subtitle: 'Highlight the tools and strengths you use most.' },
];
const FALLBACK_TEMPLATES = [
  { id: 'atlas', name: 'Atlas', description: 'Minimal and confident' },
  { id: 'meridian', name: 'Meridian', description: 'Serif headings with a deep navy accent' },
  { id: 'slate', name: 'Slate', description: 'Clean sans-serif with a muted blue-grey accent' },
  { id: 'ledger', name: 'Ledger', description: 'Space-efficient layout for long work histories' },
  { id: 'verdant', name: 'Verdant — Green Rail', description: 'Serif nameplate with a green side rule and shaded section labels' },
  { id: 'cobalt', name: 'Cobalt — Two Column', description: 'Two-column layout with a blue name banner and shaded detail panels' },
  { id: 'editorial', name: 'Editorial — Numbered Serif', description: 'Centered serif nameplate with numbered sections and warm paper tone' },
  { id: 'modern', name: 'Modern', description: 'Contemporary design with teal accents' },
  { id: 'classic', name: 'Classic', description: 'Traditional serif single-column format' },
];
const emptyRole = () => ({ title: '', company: '', startDate: '', endDate: '', highlights: '' });
const emptySchool = () => ({ degree: '', school: '', graduationYear: '' });
const lines = (value) => String(value || '').split('\n').map((line) => line.trim()).filter(Boolean);

function Field({ label, children, optional = false }) {
  return <label className="field"><span className="field-label">{label}{optional && <small>· optional</small>}</span>{children}</label>;
}

function ResumeSection({ title, children }) {
  const sectionName = title.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  return <section className={`resume-section resume-section-${sectionName}`}><div className="resume-section-heading"><h3>{title}</h3><div /></div>{children}</section>;
}

export default function HomePage() {
  const [person, setPerson] = useState({ fullName: '', email: '', phone: '', location: '', linkedin: '', github: '' });
  const [roles, setRoles] = useState([emptyRole()]);
  const [schools, setSchools] = useState([emptySchool()]);
  const [skills, setSkills] = useState('');
  const [summary, setSummary] = useState('');
  const [jobTitle, setJobTitle] = useState('');
  const [jobDescription, setJobDescription] = useState('');
  const [templates, setTemplates] = useState(FALLBACK_TEMPLATES);
  const [template, setTemplate] = useState('atlas');
  const [resume, setResume] = useState(null);
  const [html, setHtml] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [activeSection, setActiveSection] = useState(0);
  const [zoom, setZoom] = useState(100);
  const [documentTitle, setDocumentTitle] = useState('Product Designer Resume');
  const [downloadOpen, setDownloadOpen] = useState(false);
  const [templateMenuOpen, setTemplateMenuOpen] = useState(false);
  const templateMenuRef = useRef(null);
  const [theme, setTheme] = useState('light');

  const firstName = person.fullName.split(' ')[0] || '';
  const lastName = person.fullName.split(' ').slice(1).join(' ');
  const displayName = useMemo(() => person.fullName.trim() || 'Your name', [person.fullName]);

  useEffect(() => {
    let cancelled = false;
    fetch(`${API}/api/templates`).then((response) => response.json()).then((data) => {
      if (cancelled || !Array.isArray(data.templates) || data.templates.length === 0) return;
      setTemplates(data.templates);
      if (data.defaultTemplate) setTemplate(data.defaultTemplate);
    }).catch(() => {});
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    const savedTheme = window.localStorage.getItem('mj-ai-theme');
    const initialTheme = savedTheme || (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
    setTheme(initialTheme);
    document.documentElement.dataset.theme = initialTheme;
  }, []);

  function toggleTheme() {
    const nextTheme = theme === 'dark' ? 'light' : 'dark';
    setTheme(nextTheme);
    document.documentElement.dataset.theme = nextTheme;
    window.localStorage.setItem('mj-ai-theme', nextTheme);
  }

  useEffect(() => {
    if (!templateMenuOpen) return undefined;
    const closeOnOutsideClick = (event) => {
      if (!templateMenuRef.current?.contains(event.target)) setTemplateMenuOpen(false);
    };
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') setTemplateMenuOpen(false);
    };
    document.addEventListener('mousedown', closeOnOutsideClick);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('mousedown', closeOnOutsideClick);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [templateMenuOpen]);

  function updatePerson(key, value) { setPerson((current) => ({ ...current, [key]: value })); }
  function updateList(setter, index, key, value) {
    setter((current) => current.map((item, i) => (i === index ? { ...item, [key]: value } : item)));
  }

  async function generate(event) {
    event?.preventDefault();
    setError('');
    setLoading(true);
    setResume(null);
    setHtml('');
    try {
      const profile = {
        personalInfo: person,
        summary,
        experiences: roles.filter((role) => role.title || role.company).map((role) => ({
          ...role, endDate: role.endDate || 'Present', highlights: lines(role.highlights),
        })),
        education: schools.filter((school) => school.degree || school.school),
        skills: { languages: [], frameworks: [], databases: [], tools: skills.split(',').map((item) => item.trim()).filter(Boolean), aiDev: [] },
      };
      const response = await fetch(`${API}/api/resume`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ profile, jobDescription, jobTitle, template }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || 'Could not generate the resume.');
      if (!data.resume || typeof data.resume !== 'object') {
        throw new Error('The API finished generation but did not return resume data. Check that the frontend and backend are deployed from the same version.');
      }

      let previewHtml = typeof data.html === 'string' ? data.html : '';
      if (!previewHtml.trim()) {
        const renderResponse = await fetch(`${API}/api/resume/render`, {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ resume: data.resume, template: data.template || template }),
        });
        const renderData = await renderResponse.json();
        if (!renderResponse.ok || typeof renderData.html !== 'string' || !renderData.html.trim()) {
          throw new Error(renderData.message || 'The resume was generated, but the API did not return a preview. Check that the deployed backend is up to date.');
        }
        previewHtml = renderData.html;
      }

      setResume(data.resume);
      setHtml(previewHtml);
    } catch (err) {
      setError(err.message || 'Could not reach the resume API.');
    } finally { setLoading(false); }
  }

  async function changeTemplate(nextTemplate) {
    setTemplate(nextTemplate);
    if (!resume) return;
    setError('');
    try {
      const response = await fetch(`${API}/api/resume/render`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ resume, template: nextTemplate }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || 'Could not switch the template.');
      setHtml(data.html || '');
    } catch (err) { setError(err.message || 'Could not switch the template.'); }
  }

  function download() {
    const blob = new Blob([html], { type: 'text/html' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url; link.download = `${person.fullName || 'resume'}.html`; link.click();
    URL.revokeObjectURL(url);
  }

  async function downloadFile(format) {
    setDownloadOpen(false);
    if (!resume) {
      setError('Generate your resume before downloading it.');
      return;
    }
    setError('');
    try {
      const response = await fetch(`${API}/api/resume/download`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ resume, format, template }),
      });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.message || `Could not download the ${format.toUpperCase()} file.`);
      }
      const file = await response.blob();
      const url = URL.createObjectURL(file);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${person.fullName || 'resume'}.${format}`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      setError(err.message || `Could not download the ${format.toUpperCase()} file.`);
    }
  }

  function renderStep() {
    if (activeSection === 0) return <div className="form-card">
      <div className="form-heading"><h2>Contact information</h2><p>Only the details you enter appear on your resume.</p></div><div className="divider" />
      <div className="field-row">
        <Field label="First name"><input autoComplete="given-name" value={firstName} onChange={(e) => updatePerson('fullName', `${e.target.value} ${lastName}`.trim())} /></Field>
        <Field label="Last name"><input autoComplete="family-name" value={lastName} onChange={(e) => updatePerson('fullName', `${firstName} ${e.target.value}`.trim())} /></Field>
      </div>
      <Field label="Email address"><input type="email" autoComplete="email" value={person.email} onChange={(e) => updatePerson('email', e.target.value)} /></Field>
      <div className="field-row">
        <Field label="Phone number" optional><input type="tel" autoComplete="tel" value={person.phone} onChange={(e) => updatePerson('phone', e.target.value)} /></Field>
        <Field label="Location" optional><input autoComplete="address-level2" value={person.location} onChange={(e) => updatePerson('location', e.target.value)} /></Field>
      </div>
      <div className="field-row">
        <Field label="LinkedIn" optional><input type="url" value={person.linkedin} onChange={(e) => updatePerson('linkedin', e.target.value)} /></Field>
        <Field label="GitHub" optional><input type="url" value={person.github} onChange={(e) => updatePerson('github', e.target.value)} /></Field>
      </div>
    </div>;
    if (activeSection === 1) return <div className="form-card">
      <div className="form-heading"><h2>Role and summary</h2><p>Tell us what you are applying for and what makes you a strong fit.</p></div><div className="divider" />
      <Field label="Target job title"><input value={jobTitle} onChange={(e) => setJobTitle(e.target.value)} placeholder="e.g. Product Designer" /></Field>
      <Field label="Job description"><textarea required className="field-textarea job-description" value={jobDescription} onChange={(e) => setJobDescription(e.target.value)} placeholder="Paste the job description here" /></Field>
      <Field label="Current professional summary" optional><textarea className="field-textarea" value={summary} onChange={(e) => setSummary(e.target.value)} placeholder="A few sentences about your experience and strengths" /></Field>
    </div>;
    if (activeSection === 2) return <div className="form-card">
      <div className="form-heading form-heading-row"><div><h2>Work experience</h2><p>Add your recent roles and measurable achievements.</p></div><button type="button" className="text-action" onClick={() => setRoles((current) => [...current, emptyRole()])}>＋ Add role</button></div><div className="divider" />
      {roles.map((role, index) => <div className="entry-card" key={index}>
        <div className="field-row"><Field label="Job title"><input value={role.title} onChange={(e) => updateList(setRoles, index, 'title', e.target.value)} placeholder="Product Designer" /></Field><Field label="Company"><input value={role.company} onChange={(e) => updateList(setRoles, index, 'company', e.target.value)} /></Field></div>
        <div className="field-row"><Field label="Start date"><input value={role.startDate} onChange={(e) => updateList(setRoles, index, 'startDate', e.target.value)} placeholder="2022" /></Field><Field label="End date"><input value={role.endDate} onChange={(e) => updateList(setRoles, index, 'endDate', e.target.value)} placeholder="Present" /></Field></div>
        <Field label="Achievements, one per line"><textarea className="field-textarea" value={role.highlights} onChange={(e) => updateList(setRoles, index, 'highlights', e.target.value)} placeholder="Led a redesign that improved activation by 24%" /></Field>
        {roles.length > 1 && <button type="button" className="remove-action" onClick={() => setRoles((current) => current.filter((_, i) => i !== index))}>Remove role</button>}
      </div>)}
    </div>;
    if (activeSection === 3) return <div className="form-card">
      <div className="form-heading form-heading-row"><div><h2>Education</h2><p>Add the education that supports your experience.</p></div><button type="button" className="text-action" onClick={() => setSchools((current) => [...current, emptySchool()])}>＋ Add education</button></div><div className="divider" />
      {schools.map((school, index) => <div className="entry-card" key={index}><div className="field-row"><Field label="Degree"><input value={school.degree} onChange={(e) => updateList(setSchools, index, 'degree', e.target.value)} placeholder="BFA, Communication Design" /></Field><Field label="School"><input value={school.school} onChange={(e) => updateList(setSchools, index, 'school', e.target.value)} /></Field></div><Field label="Graduation year" optional><input value={school.graduationYear} onChange={(e) => updateList(setSchools, index, 'graduationYear', e.target.value)} /></Field>{schools.length > 1 && <button type="button" className="remove-action" onClick={() => setSchools((current) => current.filter((_, i) => i !== index))}>Remove education</button>}</div>)}
    </div>;
    return <div className="form-card">
      <div className="form-heading"><h2>Skills</h2><p>List the tools and strengths that are most relevant to this role.</p></div><div className="divider" />
      <Field label="Skills, separated by commas"><textarea className="field-textarea skills-input" value={skills} onChange={(e) => setSkills(e.target.value)} placeholder="Product strategy, user research, prototyping, Figma" /></Field>
      <div className="tip"><span className="tip-icon">✳</span><span>We’ll use the job description to prioritize relevant skills and tailor your resume.</span></div>
      <Field label="Resume template"><select value={template} onChange={(e) => changeTemplate(e.target.value)}>{templates.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></Field>
    </div>;
  }

  return <main className="app-shell">
    <header className="app-topbar">
      <div className="topbar-left">
        <a className="topbar-brand" href="#" aria-label="MJ home"><span className="mjai-mark">MJ</span><strong>MJ</strong></a>
        <span className="topbar-divider" />
        <label className="document-title"><input aria-label="Resume title" value={documentTitle} onChange={(event) => setDocumentTitle(event.target.value)} /><span aria-hidden="true">✎</span></label>
      </div>
      <div className="topbar-right"><span className="save-status"><span aria-hidden="true">✓</span> All changes saved</span><button type="button" className="theme-toggle" onClick={toggleTheme} aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`} aria-pressed={theme === 'dark'} title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}>{theme === 'dark' ? <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3.5"/><path d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42"/></svg> : <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.5 14.2A8.5 8.5 0 0 1 9.8 3.5 8.6 8.6 0 1 0 20.5 14.2Z"/></svg>}<span>{theme === 'dark' ? 'Light' : 'Dark'}</span></button><div className="download-menu-wrap"><button type="button" className="pdf-button" aria-haspopup="menu" aria-expanded={downloadOpen} onClick={() => setDownloadOpen((open) => !open)}><span aria-hidden="true">⇩</span> Download <span className="download-caret" aria-hidden="true">⌄</span></button>{downloadOpen && <div className="download-menu" role="menu" aria-label="Choose download format"><p>Which format would you like?</p><button type="button" role="menuitem" onClick={() => downloadFile('pdf')}><span className="format-icon">PDF</span><span><strong>PDF</strong><small>Portable document</small></span></button><button type="button" role="menuitem" onClick={() => downloadFile('docx')}><span className="format-icon word-icon">W</span><span><strong>Word</strong><small>Microsoft Word (.docx)</small></span></button></div>}</div></div>
    </header>
    <div className="builder-shell">
    <aside className="section-nav" aria-label="Resume sections">
      <div><p className="nav-eyebrow">RESUME SECTIONS</p>
        <nav className="section-list">{SECTIONS.map((section, index) => <button className={activeSection === index ? 'section-link active' : 'section-link'} key={section.name} onClick={() => setActiveSection(index)} aria-current={activeSection === index ? 'step' : undefined}><span className="section-number">{index + 1}</span><span>{section.name}</span>{activeSection === index && <span className="active-chevron">›</span>}</button>)}</nav>
      </div>
      <div className="privacy-note"><strong><span aria-hidden="true">◈</span> Private by default</strong><span>Your information stays in this draft.</span></div>
    </aside>

    <section className="editor"><form className="editor-content" onSubmit={generate}>
      <header className="editor-header"><span className="step-label">STEP {activeSection + 1} OF {SECTIONS.length}</span><h1>{SECTIONS[activeSection].name}</h1><p>{SECTIONS[activeSection].subtitle}</p></header>
      {renderStep()}
      {error && <p className="error-message" role="alert">{error}</p>}
      <footer className="editor-footer"><div /><div className="continue-row"><button type="button" className="back-button" onClick={() => setActiveSection((current) => Math.max(0, current - 1))} disabled={activeSection === 0}>Back</button><span>{activeSection < SECTIONS.length - 1 ? `Next: ${SECTIONS[activeSection + 1].name}` : 'Ready to tailor your resume?'}</span>{activeSection < SECTIONS.length - 1 ? <button type="button" onClick={() => setActiveSection((current) => Math.min(current + 1, SECTIONS.length - 1))}>Continue <span aria-hidden="true">→</span></button> : <button type="submit" disabled={loading || !person.fullName.trim() || !jobDescription.trim()}>{loading ? 'Writing…' : 'Generate resume'} <span aria-hidden="true">→</span></button>}</div></footer>
    </form></section>

    <section className="preview-workspace">
      <header className="preview-toolbar"><div className="preview-status"><strong>Resume preview</strong><span><i />{html ? 'Ready' : 'Live draft'}</span></div><div className="template-menu-wrap" ref={templateMenuRef}><button type="button" className="template-select" aria-haspopup="listbox" aria-expanded={templateMenuOpen} aria-controls="template-options" onClick={() => setTemplateMenuOpen((open) => !open)}><span className="template-button-label">Template</span><strong>{templates.find((item) => item.id === template)?.name || template}</strong><svg className="template-arrow" viewBox="0 0 16 16" aria-hidden="true"><path d="m3.5 5.5 4.5 4 4.5-4" /></svg></button>{templateMenuOpen && <div className="template-menu" id="template-options" role="listbox" aria-label="Choose a resume template"><div className="template-menu-heading"><strong>Choose a template</strong><span>Pick a look for your resume</span></div><div className="template-option-list">{templates.map((item) => <button type="button" role="option" aria-selected={template === item.id} className={template === item.id ? 'template-option selected' : 'template-option'} key={item.id} onClick={() => { changeTemplate(item.id); setTemplateMenuOpen(false); }}><span className={`template-swatch swatch-${item.id}`} aria-hidden="true"><i /><i /><i /><i /></span><span className="template-option-copy"><strong>{item.name}{['verdant', 'cobalt', 'editorial'].includes(item.id) && <small className="template-new-badge">NEW</small>}</strong><small>{item.description}</small></span><span className="template-option-check" aria-hidden="true">{template === item.id ? '✓' : ''}</span></button>)}</div></div>}</div></header>
      <div className="paper-stage"><div className="paper-zoom" style={{ transform: `scale(${zoom / 100})` }}>{html ? <iframe className="generated-resume" title="Generated resume preview" sandbox="" srcDoc={html} /> : <article className={`resume-paper template-${template}`} aria-label="Live resume preview">
        <header className="candidate-heading"><h2>{displayName}</h2><strong>{jobTitle.toUpperCase() || 'PROFESSIONAL TITLE'}</strong><p>{[person.location, person.email, person.phone, person.linkedin, person.github].filter(Boolean).join('   ·   ')}</p></header>
        {summary && <ResumeSection title="PROFILE"><p>{summary}</p></ResumeSection>}
        {roles.some((role) => role.title || role.company) && <ResumeSection title="EXPERIENCE">{roles.filter((role) => role.title || role.company).map((role, index) => <div className="role" key={index}><div><strong>{role.title || 'Job title'}</strong><span>{[role.startDate, role.endDate || (role.startDate ? 'Present' : '')].filter(Boolean).join(' – ')}</span></div><b>{role.company}</b>{lines(role.highlights).map((line, itemIndex) => <p key={itemIndex}>• &nbsp;{line}</p>)}</div>)}</ResumeSection>}
        {schools.some((school) => school.degree || school.school) && <ResumeSection title="EDUCATION">{schools.filter((school) => school.degree || school.school).map((school, index) => <div className="degree" key={index}><strong>{school.degree || school.school}</strong><span>{school.graduationYear}</span></div>)}</ResumeSection>}
        {skills && <ResumeSection title="SKILLS"><p>{skills}</p></ResumeSection>}
        {!person.fullName && !summary && !roles.some((role) => role.title || role.company) && !skills && <p className="preview-hint">Your resume preview will take shape as you add your details.</p>}
      </article>}</div></div>
      <footer className="preview-footer"><span>{html && <button type="button" className="download-button" onClick={download}>↓ Download HTML</button>}</span><div className="zoom-control"><button type="button" aria-label="Zoom out" onClick={() => setZoom((current) => Math.max(70, current - 10))}>−</button><button type="button" onClick={() => setZoom(100)}>Fit page</button><button type="button" aria-label="Zoom in" onClick={() => setZoom((current) => Math.min(110, current + 10))}>＋</button></div></footer>
    </section>
    </div>
  </main>;
}
