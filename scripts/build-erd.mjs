import { copyFileSync, createWriteStream, mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import PDFDocument from 'pdfkit';

const W = 1600;
const H = 1100;
const BOX_W = 440;
const BOX_X = [40, 560, 1080];
const COL_START_Y = 122;
const ROW_GAP = 24;

const entities = {
  users: {
    column: 0,
    fields: [
      ['id', 'TEXT', 'PK'],
      ['username', 'TEXT', 'UQ'],
      ['email', 'TEXT', 'UQ'],
      ['phone', 'TEXT', 'UQ'],
      ['password_hash', 'TEXT', ''],
      ['target_band', 'REAL', ''],
      ['exam_date', 'TEXT', ''],
      ['email_verified', 'INTEGER', ''],
      ['phone_verified', 'INTEGER', ''],
    ],
  },
  sessions: {
    column: 0,
    fields: [
      ['id', 'TEXT', 'PK'],
      ['user_id', 'TEXT', 'FK'],
      ['user_agent', 'TEXT', ''],
      ['expires_at', 'INTEGER', ''],
      ['created_at', 'TEXT', ''],
    ],
  },
  verification_codes: {
    column: 0,
    fields: [
      ['id', 'TEXT', 'PK'],
      ['user_id', 'TEXT', 'FK'],
      ['channel', 'TEXT', ''],
      ['destination', 'TEXT', ''],
      ['code_hash', 'TEXT', ''],
      ['expires_at', 'INTEGER', ''],
      ['attempts', 'INTEGER', ''],
    ],
  },
  uploads: {
    column: 0,
    fields: [
      ['id', 'TEXT', 'PK'],
      ['user_id', 'TEXT', 'FK'],
      ['file_name', 'TEXT', ''],
      ['mime_type', 'TEXT', ''],
      ['url', 'TEXT', ''],
      ['provider', 'TEXT', ''],
    ],
  },
  ratings: {
    column: 0,
    fields: [
      ['id', 'TEXT', 'PK'],
      ['user_id', 'TEXT', 'FK'],
      ['target_type', 'TEXT', ''],
      ['target_id', 'TEXT', ''],
      ['stars', 'INTEGER', ''],
      ['review', 'TEXT', ''],
    ],
  },
  posts: {
    column: 1,
    fields: [
      ['id', 'TEXT', 'PK'],
      ['user_id', 'TEXT', 'FK'],
      ['title', 'TEXT', ''],
      ['body', 'TEXT', ''],
      ['category', 'TEXT', ''],
      ['skill', 'TEXT', ''],
      ['visibility', 'TEXT', ''],
      ['cover_url', 'TEXT', ''],
    ],
  },
  comments: {
    column: 1,
    fields: [
      ['id', 'TEXT', 'PK'],
      ['post_id', 'TEXT', 'FK'],
      ['user_id', 'TEXT', 'FK'],
      ['parent_id', 'TEXT', 'FK'],
      ['body', 'TEXT', ''],
      ['created_at', 'TEXT', ''],
    ],
  },
  reactions: {
    column: 1,
    fields: [
      ['id', 'TEXT', 'PK'],
      ['user_id', 'TEXT', 'FK'],
      ['target_type', 'TEXT', ''],
      ['target_id', 'TEXT', ''],
      ['type', 'TEXT', ''],
      ['created_at', 'TEXT', ''],
    ],
  },
  lessons: {
    column: 1,
    fields: [
      ['id', 'TEXT', 'PK'],
      ['title', 'TEXT', ''],
      ['skill', 'TEXT', ''],
      ['topic', 'TEXT', ''],
      ['youtube_id', 'TEXT', ''],
      ['duration_seconds', 'INTEGER', ''],
      ['thumbnail_url', 'TEXT', ''],
    ],
  },
  lesson_progress: {
    column: 1,
    fields: [
      ['user_id', 'TEXT', 'PK,FK'],
      ['lesson_id', 'TEXT', 'PK,FK'],
      ['position_seconds', 'INTEGER', ''],
      ['completed', 'INTEGER', ''],
    ],
  },
  practice_tests: {
    column: 2,
    fields: [
      ['id', 'TEXT', 'PK'],
      ['kind', 'TEXT', ''],
      ['title', 'TEXT', ''],
      ['difficulty', 'TEXT', ''],
      ['time_limit_minutes', 'INTEGER', ''],
      ['payload', 'TEXT', ''],
      ['audio_url', 'TEXT', ''],
      ['youtube_id', 'TEXT', ''],
    ],
  },
  attempts: {
    column: 2,
    fields: [
      ['id', 'TEXT', 'PK'],
      ['user_id', 'TEXT', 'FK'],
      ['test_id', 'TEXT', 'FK'],
      ['score', 'REAL', ''],
      ['band', 'REAL', ''],
      ['time_taken_seconds', 'INTEGER', ''],
      ['created_at', 'TEXT', ''],
    ],
  },
  centers: {
    column: 2,
    fields: [
      ['id', 'TEXT', 'PK'],
      ['name', 'TEXT', ''],
      ['address', 'TEXT', ''],
      ['city', 'TEXT', ''],
      ['lat', 'REAL', ''],
      ['lng', 'REAL', ''],
      ['price_bdt', 'INTEGER', ''],
      ['seats', 'INTEGER', ''],
    ],
  },
  bookings: {
    column: 2,
    fields: [
      ['id', 'TEXT', 'PK'],
      ['user_id', 'TEXT', 'FK'],
      ['center_id', 'TEXT', 'FK'],
      ['date', 'TEXT', ''],
      ['time_slot', 'TEXT', ''],
      ['test_type', 'TEXT', ''],
      ['notes', 'TEXT', ''],
      ['status', 'TEXT', ''],
    ],
  },
};

const relationships = [
  ['users', 'sessions'],
  ['users', 'verification_codes'],
  ['users', 'uploads'],
  ['users', 'ratings'],
  ['users', 'posts'],
  ['users', 'comments'],
  ['users', 'reactions'],
  ['users', 'lesson_progress'],
  ['users', 'attempts'],
  ['users', 'bookings'],
  ['posts', 'comments'],
  ['posts', 'reactions'],
  ['posts', 'ratings'],
  ['lessons', 'lesson_progress'],
  ['practice_tests', 'attempts'],
  ['centers', 'bookings'],
  ['centers', 'ratings'],
];

// Layout each column top-down.
const layout = {};
for (const [name, entity] of Object.entries(entities)) {
  layout[name] = { ...entity, height: 34 + entity.fields.length * 19 + 12 };
}
for (let column = 0; column < 3; column += 1) {
  let y = COL_START_Y;
  for (const [name, entity] of Object.entries(layout)) {
    if (entity.column !== column) continue;
    entity.x = BOX_X[column];
    entity.y = y;
    entity.width = BOX_W;
    y += entity.height + ROW_GAP;
  }
}

function escapeXml(value) {
  return String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function anchors(source, target) {
  const s = layout[source];
  const t = layout[target];
  if (s.column === t.column) {
    return {
      x1: s.x + s.width / 2,
      y1: s.y + s.height,
      x2: t.x + t.width / 2,
      y2: t.y,
    };
  }
  if (s.column < t.column) {
    return {
      x1: s.x + s.width,
      y1: s.y + Math.min(s.height - 18, 42),
      x2: t.x,
      y2: t.y + Math.min(t.height - 18, 42),
    };
  }
  return {
    x1: s.x,
    y1: s.y + Math.min(s.height - 18, 42),
    x2: t.x + t.width,
    y2: t.y + Math.min(t.height - 18, 42),
  };
}

function pathFor(source, target) {
  const { x1, y1, x2, y2 } = anchors(source, target);
  if (layout[source].column === layout[target].column) {
    const midY = (y1 + y2) / 2;
    return { d: `M ${x1} ${y1} V ${midY} H ${x2} V ${y2}`, x1, y1, x2, y2 };
  }
  const midX = (x1 + x2) / 2;
  return { d: `M ${x1} ${y1} H ${midX} V ${y2} H ${x2}`, x1, y1, x2, y2 };
}

function svgDocument() {
  const parts = [];
  parts.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="IELTS Prep BD entity relationship diagram">`);
  parts.push(`<defs><marker id="arrow" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto"><path d="M0,0 L8,4 L0,8 Z" fill="#8E8068"/></marker></defs>`);
  parts.push(`<rect width="${W}" height="${H}" fill="#F6F1E7"/>`);
  parts.push(`<text x="40" y="58" font-family="Georgia, serif" font-size="30" font-weight="600" fill="#1C1B18">IELTS Prep BD — Entity Relationship Diagram</text>`);
  parts.push(`<text x="40" y="84" font-family="Helvetica, Arial, sans-serif" font-size="12" fill="#6B6459">15 entities · SQLite · ${new Date().toISOString().slice(0, 10)} · PK primary key · FK foreign key · UQ unique</text>`);

  for (const [source, target] of relationships) {
    const { d } = pathFor(source, target);
    parts.push(`<path d="${d}" fill="none" stroke="#B4A68F" stroke-width="1.15" marker-end="url(#arrow)"/>`);
  }

  for (const [name, entity] of Object.entries(layout)) {
    const { x, y, width, height, fields } = entity;
    parts.push(`<rect x="${x}" y="${y}" width="${width}" height="${height}" rx="10" fill="#FFFCF6" stroke="#DED4C4"/>`);
    parts.push(`<rect x="${x}" y="${y}" width="${width}" height="34" rx="10" fill="#243044"/>`);
    parts.push(`<rect x="${x}" y="${y + 24}" width="${width}" height="10" fill="#243044"/>`);
    parts.push(`<text x="${x + 14}" y="${y + 22}" font-family="Helvetica, Arial, sans-serif" font-size="13" font-weight="700" fill="#FFFCF6">${escapeXml(name)}</text>`);
    fields.forEach(([field, type, key], index) => {
      const rowY = y + 34 + index * 19 + 14;
      if (key) {
        const label = key === 'PK,FK' ? 'PK' : key;
        parts.push(`<rect x="${x + 12}" y="${rowY - 10}" width="22" height="14" rx="3" fill="${key.includes('PK') ? '#FFE7B3' : '#E7EAF0'}"/>`);
        parts.push(`<text x="${x + 23}" y="${rowY + 1}" text-anchor="middle" font-family="Helvetica, Arial, sans-serif" font-size="8" font-weight="700" fill="#1C1B18">${label}</text>`);
      }
      parts.push(`<text x="${x + (key ? 42 : 14)}" y="${rowY}" font-family="Helvetica, Arial, sans-serif" font-size="10.5" fill="#1C1B18">${escapeXml(field)}</text>`);
      parts.push(`<text x="${x + width - 14}" y="${rowY}" text-anchor="end" font-family="Helvetica, Arial, sans-serif" font-size="8.5" fill="#8A8071">${escapeXml(type)}</text>`);
    });
  }

  parts.push(`<text x="40" y="${H - 24}" font-family="Helvetica, Arial, sans-serif" font-size="10" fill="#6B6459">Relationships are 1:N unless noted by the unique key. comments.parent_id is a self-reference.</text>`);
  parts.push('</svg>');
  return parts.join('');
}

function pdfDocument(file) {
  const doc = new PDFDocument({ size: 'A3', layout: 'landscape', margin: 24, info: { Title: 'IELTS Prep BD ERD', Author: 'IELTS Prep BD' } });
  const stream = createWriteStream(file);
  doc.pipe(stream);
  const scale = Math.min((doc.page.width - 48) / W, (doc.page.height - 48) / H);
  doc.save();
  doc.translate(24, 24);
  doc.scale(scale);
  doc.rect(0, 0, W, H).fill('#F6F1E7');
  doc.font('Helvetica-Bold').fontSize(30).fillColor('#1C1B18').text('IELTS Prep BD — Entity Relationship Diagram', 40, 34, { width: W - 80 });
  doc.font('Helvetica').fontSize(12).fillColor('#6B6459').text(`15 entities · SQLite · ${new Date().toISOString().slice(0, 10)} · PK primary key · FK foreign key · UQ unique`, 40, 70, { width: W - 80 });

  for (const [source, target] of relationships) {
    const { x1, y1, x2, y2 } = anchors(source, target);
    if (layout[source].column === layout[target].column) {
      const midY = (y1 + y2) / 2;
      doc.moveTo(x1, y1).lineTo(x1, midY).lineTo(x2, midY).lineTo(x2, y2).strokeColor('#B4A68F').lineWidth(1.1).stroke();
    } else {
      const midX = (x1 + x2) / 2;
      doc.moveTo(x1, y1).lineTo(midX, y1).lineTo(midX, y2).lineTo(x2, y2).strokeColor('#B4A68F').lineWidth(1.1).stroke();
    }
    doc.moveTo(x2, y2).lineTo(x2 - 7, y2 - 3.5).lineTo(x2 - 7, y2 + 3.5).closePath().fill('#8E8068');
  }

  for (const [name, entity] of Object.entries(layout)) {
    const { x, y, width, height, fields } = entity;
    doc.roundedRect(x, y, width, height, 10).fillAndStroke('#FFFCF6', '#DED4C4');
    doc.rect(x, y, width, 34).fill('#243044');
    doc.rect(x, y + 24, width, 10).fill('#243044');
    doc.font('Helvetica-Bold').fontSize(13).fillColor('#FFFCF6').text(name, x + 14, y + 10, { width: width - 28 });
    fields.forEach(([field, type, key], index) => {
      const rowY = y + 34 + index * 19 + 4;
      if (key) {
        const label = key === 'PK,FK' ? 'PK' : key;
        doc.roundedRect(x + 12, rowY, 22, 14, 3).fill(key.includes('PK') ? '#FFE7B3' : '#E7EAF0');
        doc.font('Helvetica-Bold').fontSize(7.5).fillColor('#1C1B18').text(label, x + 12, rowY + 3, { width: 22, align: 'center' });
      }
      doc.font('Helvetica').fontSize(10.5).fillColor('#1C1B18').text(field, x + (key ? 42 : 14), rowY + 2, { width: width - 60 });
      doc.font('Helvetica').fontSize(8).fillColor('#8A8071').text(type, x + width - 110, rowY + 3, { width: 96, align: 'right' });
    });
  }
  doc.font('Helvetica').fontSize(10).fillColor('#6B6459').text('Relationships are 1:N unless noted by the unique key. comments.parent_id is a self-reference.', 40, H - 34, { width: W - 80 });
  doc.restore();
  doc.end();
  return new Promise((resolvePromise) => stream.on('finish', resolvePromise));
}

mkdirSync(resolve('docs'), { recursive: true });
mkdirSync(resolve('public'), { recursive: true });
const svg = svgDocument();
writeFileSync(resolve('docs/ERD.svg'), svg);
writeFileSync(resolve('public/ERD.svg'), svg);
await pdfDocument(resolve('docs/ERD.pdf'));
copyFileSync(resolve('docs/ERD.pdf'), resolve('public/ERD.pdf'));
console.log('Wrote docs/ERD.svg, docs/ERD.pdf, public/ERD.svg, public/ERD.pdf');
