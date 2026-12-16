require('dotenv').config();

const express = require('express');
const cors = require('cors');
const { generateResume } = require('./services/resumeGenerator');
const { renderResumeHtml } = require('./services/resumeHtmlRenderer');
const { createPdf, createDocx } = require('./services/documentDownloads');
const { PUPPETEER_TEMPLATES, getTemplateById, DEFAULT_PUPPETEER_TEMPLATE } = require('./config/puppeteerTemplates');

const app = express();
const PORT = process.env.PORT || 3013;
const defaultFrontendOrigins = [
  'http://localhost:3002',
  'http://127.0.0.1:3002',
  'http://localhost:3012',
  'http://127.0.0.1:3012',
];
const frontendOrigins = new Set(
  (process.env.FRONTEND_ORIGINS
    ? process.env.FRONTEND_ORIGINS.split(',')
    : defaultFrontendOrigins)
    .map((origin) => origin.trim().replace(/\/$/, ''))
    .filter(Boolean)
);

app.use(cors({
  origin(origin, callback) {
    if (!origin || frontendOrigins.has(origin.replace(/\/$/, ''))) {
      return callback(null, true);
    }
    return callback(null, false);
  },
}));
app.use(express.json({ limit: '1mb' }));

app.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    resumeGenerator: Boolean(process.env.NVIDIA_API_KEY),
  });
});

function chosenTemplate(id) {
  return getTemplateById(id) ? id : DEFAULT_PUPPETEER_TEMPLATE;
}

app.get('/api/templates', (req, res) => {
  res.json({
    defaultTemplate: DEFAULT_PUPPETEER_TEMPLATE,
    templates: PUPPETEER_TEMPLATES.map(({ id, name, description, category }) => ({
      id, name, description, category,
    })),
  });
});

app.post('/api/resume/render', (req, res) => {
  const { resume, template } = req.body || {};
  if (!resume || typeof resume !== 'object') {
    return res.status(400).json({ message: 'Resume data is required.' });
  }
  const templateId = chosenTemplate(template);
  res.json({ html: renderResumeHtml(resume, templateId), template: templateId });
});

app.post('/api/resume/download', (req, res) => {
  const { resume, format, template } = req.body || {};
  if (!resume || typeof resume !== 'object') {
    return res.status(400).json({ message: 'Generate a resume before downloading.' });
  }
  if (format !== 'pdf' && format !== 'docx') {
    return res.status(400).json({ message: 'Choose PDF or Word format.' });
  }

  const extension = format === 'pdf' ? 'pdf' : 'docx';
  const contentType = format === 'pdf'
    ? 'application/pdf'
    : 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  const filenameBase = String(resume.personalInfo?.fullName || 'resume')
    .normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zA-Z0-9_-]+/g, '-').replace(/^-+|-+$/g, '') || 'resume';
  const filename = `${filenameBase}.${extension}`;
  const templateId = chosenTemplate(template);
  const output = format === 'pdf' ? createPdf(resume, templateId) : createDocx(resume, templateId);

  res.setHeader('Content-Type', contentType);
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"; filename*=UTF-8''${encodeURIComponent(`${resume.personalInfo?.fullName || 'resume'}.${extension}`)}`);
  res.setHeader('Content-Length', output.length);
  return res.send(output);
});

app.post('/api/resume', async (req, res) => {
  const { profile, jobDescription, jobTitle, template } = req.body || {};

  if (!profile || typeof profile !== 'object' || !profile.personalInfo?.fullName) {
    return res.status(400).json({ message: 'Add the candidate name before generating.' });
  }
  if (!jobDescription || !String(jobDescription).trim()) {
    return res.status(400).json({ message: 'Paste a job description before generating.' });
  }

  try {
    const result = await generateResume(
      profile,
      String(jobDescription),
      jobTitle ? String(jobTitle) : null,
      {}
    );
    const templateId = chosenTemplate(template);
    const html = renderResumeHtml(result.resumeData, templateId);
    res.json({ resume: result.resumeData, html, template: templateId });
  } catch (error) {
    const status = error.statusCode || 500;
    res.status(status).json({ message: error.message || 'Resume generation failed.' });
  }
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Resume API listening on http://localhost:${PORT}`);
  if (!process.env.NVIDIA_API_KEY) {
    console.log('NVIDIA_API_KEY is not set. Put it in resumate-backend/.env');
  }
});
