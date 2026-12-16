const zlib = require('node:zlib');

const TEMPLATE_ACCENTS = {
  atlas: '#161616', meridian: '#0b1f3a', slate: '#5b6b7c', ledger: '#1a1a1a',
  verdant: '#276749', cobalt: '#2563eb', editorial: '#b4533c', modern: '#0f766e',
  classic: '#222222', professional: '#333333', sleek: '#1d4ed8',
  'elegant-red': '#9f1239', 'black-condensed': '#a16207',
};
const accentFor = (templateId) => TEMPLATE_ACCENTS[templateId] || TEMPLATE_ACCENTS.atlas;
const pdfColor = (hex) => {
  const values = hex.match(/[0-9a-f]{2}/gi).map((part) => (parseInt(part, 16) / 255).toFixed(3));
  return values.join(' ');
};
const wordColor = (hex) => hex.replace('#', '').toUpperCase();

const clean = (value) => String(value ?? '').replace(/\s+/g, ' ').trim();
const ascii = (value) => clean(value)
  .normalize('NFKD')
  .replace(/[\u0300-\u036f]/g, '')
  .replace(/[–—]/g, '-')
  .replace(/[’‘]/g, "'")
  .replace(/[“”]/g, '"')
  .replace(/•/g, '*')
  .replace(/[^\x20-\x7E]/g, '');

function resumeRows(resume = {}) {
  const personal = resume.personalInfo || {};
  const contacts = [personal.email, personal.phone, personal.location, personal.linkedin, personal.github].map(clean).filter(Boolean);
  const rows = [
    { kind: 'name', text: ascii(personal.fullName || 'Resume') },
    ...(resume.targetJobTitle ? [{ kind: 'title', text: ascii(resume.targetJobTitle) }] : []),
    ...(contacts.length ? [{ kind: 'contact', text: ascii(contacts.join(' | ')) }] : []),
  ];
  if (resume.summary) rows.push({ kind: 'section', text: 'Professional Summary' }, { kind: 'body', text: ascii(resume.summary) });
  if ((resume.experiences || []).length) rows.push({ kind: 'section', text: 'Experience' });
  for (const exp of resume.experiences || []) {
    rows.push({ kind: 'entry', text: ascii([exp.title, exp.company].filter(Boolean).join(' | ')) });
    const dates = [exp.startDate, exp.endDate || (exp.startDate ? 'Present' : ''), exp.location].filter(Boolean).join(' - ');
    if (dates) rows.push({ kind: 'meta', text: ascii(dates) });
    for (const item of exp.highlights || []) rows.push({ kind: 'bullet', text: ascii(item) });
  }
  if ((resume.education || []).length) {
    rows.push({ kind: 'section', text: 'Education' });
    for (const edu of resume.education) {
      rows.push({ kind: 'entry', text: ascii(edu.degree || edu.school || '') });
      const details = [edu.school, edu.graduationYear].filter(Boolean).join(' | ');
      if (details) rows.push({ kind: 'meta', text: ascii(details) });
    }
  }
  if ((resume.projects || []).length) {
    rows.push({ kind: 'section', text: 'Projects' });
    for (const project of resume.projects) {
      rows.push({ kind: 'entry', text: ascii(project.name || '') });
      if (project.description) rows.push({ kind: 'body', text: ascii(project.description) });
      for (const item of project.highlights || []) rows.push({ kind: 'bullet', text: ascii(item) });
      if (project.technologies?.length) rows.push({ kind: 'meta', text: ascii(project.technologies.join(', ')) });
    }
  }
  const skillGroups = Object.entries(resume.skills || {}).filter(([, values]) => Array.isArray(values) && values.length);
  if (skillGroups.length) {
    rows.push({ kind: 'section', text: 'Skills' });
    for (const [category, values] of skillGroups) {
      const label = category === 'aiDev' ? 'AI-assisted development' : category.charAt(0).toUpperCase() + category.slice(1);
      rows.push({ kind: 'body', text: `${label}: ${ascii(values.join(', '))}` });
    }
  }
  return rows.filter((row) => row.text);
}

function wrap(text, maxChars) {
  const words = ascii(text).split(/\s+/).filter(Boolean);
  const result = [];
  let line = '';
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (next.length > maxChars && line) { result.push(line); line = word; }
    else line = next;
  }
  if (line) result.push(line);
  return result.length ? result : [''];
}

function pdfEscape(text) {
  return text.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
}

function createPdf(resume, templateId = 'atlas') {
  const accent = pdfColor(accentFor(templateId));
  const pageStreams = [[]];
  let page = 0;
  let y = 794;
  const nextPage = () => { pageStreams.push([]); page += 1; y = 794; };
  const draw = (text, { size = 10, bold = false, color = '0.16 0.24 0.19', indent = 0, gap = 0, maxChars = 96 } = {}) => {
    if (!text) return;
    y -= gap;
    for (const line of wrap(text, maxChars)) {
      const height = size > 17 ? 27 : size > 11 ? 19 : 15;
      if (y < 48 + height) nextPage();
      pageStreams[page].push(`BT /${bold ? 'F2' : 'F1'} ${size} Tf ${color} rg 1 0 0 1 ${48 + indent} ${y} Tm (${pdfEscape(line)}) Tj ET`);
      y -= height;
    }
  };
  for (const row of resumeRows(resume)) {
    if (row.kind === 'name') draw(row.text, { size: 22, bold: true, color: '0.08 0.20 0.14', maxChars: 62, gap: 2 });
    else if (row.kind === 'title') draw(row.text.toUpperCase(), { size: 10, bold: true, color: accent, maxChars: 90, gap: 2 });
    else if (row.kind === 'contact') draw(row.text, { size: 9, color: '0.30 0.34 0.31', maxChars: 100, gap: 5 });
    else if (row.kind === 'section') {
      y -= 10;
      if (y < 70) nextPage();
      pageStreams[page].push(`${accent} RG 0.8 w 48 ${y - 4} m 547 ${y - 4} l S`);
      draw(row.text.toUpperCase(), { size: 9, bold: true, color: accent, maxChars: 90, gap: 2 });
    } else if (row.kind === 'entry') draw(row.text, { size: 11, bold: true, color: '0.12 0.18 0.14', maxChars: 88, gap: 3 });
    else if (row.kind === 'meta') draw(row.text, { size: 9, color: '0.34 0.39 0.35', indent: 8, maxChars: 98 });
    else if (row.kind === 'bullet') draw(`- ${row.text}`, { size: 9.5, indent: 10, maxChars: 91 });
    else draw(row.text, { size: 10, maxChars: 98, gap: 2 });
  }
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    `<< /Type /Pages /Kids [${pageStreams.map((_, i) => `${5 + i * 2} 0 R`).join(' ')}] /Count ${pageStreams.length} >>`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>',
  ];
  pageStreams.forEach((commands, i) => {
    const pageId = 5 + i * 2;
    const contentId = pageId + 1;
    const stream = commands.join('\n');
    objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentId} 0 R >>`);
    objects.push(`<< /Length ${Buffer.byteLength(stream, 'ascii')} >>\nstream\n${stream}\nendstream`);
  });
  let output = '%PDF-1.4\n';
  const offsets = [0];
  objects.forEach((object, index) => {
    offsets.push(Buffer.byteLength(output, 'ascii'));
    output += `${index + 1} 0 obj\n${object}\nendobj\n`;
  });
  const xrefOffset = Buffer.byteLength(output, 'ascii');
  output += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets.slice(1)) output += `${String(offset).padStart(10, '0')} 00000 n \n`;
  output += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;
  return Buffer.from(output, 'ascii');
}

const crcTable = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) crc = crcTable[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function zip(files) {
  const localParts = [];
  const centralParts = [];
  let offset = 0;
  for (const [name, content] of files) {
    const nameBytes = Buffer.from(name, 'utf8');
    const data = Buffer.from(content, 'utf8');
    const compressed = zlib.deflateRawSync(data);
    const crc = crc32(data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4); local.writeUInt16LE(0x0800, 6);
    local.writeUInt16LE(8, 8); local.writeUInt32LE(crc, 14); local.writeUInt32LE(compressed.length, 18);
    local.writeUInt32LE(data.length, 22); local.writeUInt16LE(nameBytes.length, 26);
    localParts.push(local, nameBytes, compressed);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0); central.writeUInt16LE(20, 4); central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0800, 8); central.writeUInt16LE(8, 10); central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(compressed.length, 20); central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(nameBytes.length, 28); central.writeUInt32LE(offset, 42);
    centralParts.push(central, nameBytes);
    offset += local.length + nameBytes.length + compressed.length;
  }
  const centralDirectory = Buffer.concat(centralParts);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(centralDirectory.length, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([...localParts, centralDirectory, end]);
}

function xmlEscape(value) {
  return String(value ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
}

function createDocx(resume, templateId = 'atlas') {
  const accent = wordColor(accentFor(templateId));
  const paragraphs = resumeRows(resume).map((row) => {
    const sizes = { name: 36, title: 22, contact: 18, section: 20, entry: 22, meta: 17, bullet: 18, body: 19 };
    const bold = ['name', 'title', 'section', 'entry'].includes(row.kind);
    const centered = ['name', 'title', 'contact'].includes(row.kind);
    const text = row.kind === 'bullet' ? `• ${row.text}` : row.text;
    const pPr = `${centered ? '<w:jc w:val="center"/>' : ''}${row.kind === 'section' ? `<w:spacing w:before="240" w:after="80"/><w:pBdr><w:bottom w:val="single" w:sz="6" w:space="4" w:color="${accent}"/></w:pBdr>` : ''}`;
    return `<w:p><w:pPr>${pPr}</w:pPr><w:r><w:rPr>${bold ? '<w:b/>' : ''}<w:sz w:val="${sizes[row.kind] || 19}"/><w:szCs w:val="${sizes[row.kind] || 19}"/></w:rPr><w:t xml:space="preserve">${xmlEscape(text)}</w:t></w:r></w:p>`;
  }).join('');
  const document = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${paragraphs}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="850" w:right="850" w:bottom="850" w:left="850" w:header="500" w:footer="500" w:gutter="0"/></w:sectPr></w:body></w:document>`;
  return zip([
    ['[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>'],
    ['_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>'],
    ['word/document.xml', document],
  ]);
}

module.exports = { createPdf, createDocx };
