import { copyFileSync, createWriteStream, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import PDFDocument from 'pdfkit';

// Canvas geometry. The canvas height is derived from the tallest column at the
// bottom of this file, so adding entities or columns grows the drawing instead
// of overflowing it.
const W = 1600;
const MIN_H = 1100;
const MARGIN_X = 40;
const COLUMNS = 4;
const COL_GAP = 24;
const BOX_W = (W - MARGIN_X * 2 - COL_GAP * (COLUMNS - 1)) / COLUMNS;
const COL_X = Array.from({ length: COLUMNS }, (_, index) => MARGIN_X + index * (BOX_W + COL_GAP));
const COL_START_Y = 122;
const ROW_GAP = 24;
const HEADER_H = 34;
const ROW_H = 19;
const UNIQUE_ROW_H = 15;
const BOX_PAD_BOTTOM = 12;
const FOOTER_SPACE = 64;

// One entry per table in server/schema.sql, in schema column order.
// `key` markers: PK primary key, FK foreign key, UQ single-column unique.
// Composite UNIQUE constraints live in `uniques` and are rendered inside the box.
const entities = {
  users: {
    fields: [
      ['id', 'TEXT', 'PK'],
      ['username', 'TEXT', 'UQ'],
      ['email', 'TEXT', 'UQ'],
      ['phone', 'TEXT', 'UQ'],
      ['password_hash', 'TEXT', ''],
      ['display_name', 'TEXT', ''],
      ['avatar_url', 'TEXT', ''],
      ['target_band', 'REAL', ''],
      ['exam_date', 'TEXT', ''],
      ['city', 'TEXT', ''],
      ['bio', 'TEXT', ''],
      ['email_verified', 'INTEGER', ''],
      ['phone_verified', 'INTEGER', ''],
      ['created_at', 'TEXT', ''],
    ],
  },
  sessions: {
    fields: [
      ['id', 'TEXT', 'PK'],
      ['user_id', 'TEXT', 'FK'],
      ['user_agent', 'TEXT', ''],
      ['expires_at', 'INTEGER', ''],
      ['created_at', 'TEXT', ''],
    ],
  },
  verification_codes: {
    fields: [
      ['id', 'TEXT', 'PK'],
      ['user_id', 'TEXT', 'FK'],
      ['channel', 'TEXT', ''],
      ['destination', 'TEXT', ''],
      ['code_hash', 'TEXT', ''],
      ['expires_at', 'INTEGER', ''],
      ['consumed_at', 'INTEGER', ''],
      ['attempts', 'INTEGER', ''],
      ['created_at', 'TEXT', ''],
    ],
  },
  posts: {
    fields: [
      ['id', 'TEXT', 'PK'],
      ['user_id', 'TEXT', 'FK'],
      ['title', 'TEXT', ''],
      ['body', 'TEXT', ''],
      ['category', 'TEXT', ''],
      ['skill', 'TEXT', ''],
      ['visibility', 'TEXT', ''],
      ['cover_url', 'TEXT', ''],
      ['created_at', 'TEXT', ''],
      ['updated_at', 'TEXT', ''],
    ],
  },
  comments: {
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
    fields: [
      ['id', 'TEXT', 'PK'],
      ['target_type', 'TEXT', ''],
      ['target_id', 'TEXT', ''],
      ['user_id', 'TEXT', 'FK'],
      ['type', 'TEXT', ''],
      ['created_at', 'TEXT', ''],
    ],
    uniques: [['target_type', 'target_id', 'user_id']],
  },
  ratings: {
    fields: [
      ['id', 'TEXT', 'PK'],
      ['target_type', 'TEXT', ''],
      ['target_id', 'TEXT', ''],
      ['user_id', 'TEXT', 'FK'],
      ['stars', 'INTEGER', ''],
      ['review', 'TEXT', ''],
      ['created_at', 'TEXT', ''],
    ],
    uniques: [['target_type', 'target_id', 'user_id']],
  },
  uploads: {
    fields: [
      ['id', 'TEXT', 'PK'],
      ['user_id', 'TEXT', 'FK'],
      ['file_name', 'TEXT', ''],
      ['mime_type', 'TEXT', ''],
      ['size_bytes', 'INTEGER', ''],
      ['url', 'TEXT', ''],
      ['provider', 'TEXT', ''],
      ['created_at', 'TEXT', ''],
    ],
  },
  lessons: {
    fields: [
      ['id', 'TEXT', 'PK'],
      ['title', 'TEXT', ''],
      ['skill', 'TEXT', ''],
      ['topic', 'TEXT', ''],
      ['description', 'TEXT', ''],
      ['youtube_id', 'TEXT', ''],
      ['duration_seconds', 'INTEGER', ''],
      ['thumbnail_url', 'TEXT', ''],
      ['created_at', 'TEXT', ''],
    ],
  },
  lesson_progress: {
    fields: [
      ['user_id', 'TEXT', 'PK,FK'],
      ['lesson_id', 'TEXT', 'PK,FK'],
      ['position_seconds', 'INTEGER', ''],
      ['completed', 'INTEGER', ''],
      ['updated_at', 'TEXT', ''],
    ],
  },
  practice_tests: {
    fields: [
      ['id', 'TEXT', 'PK'],
      ['kind', 'TEXT', ''],
      ['title', 'TEXT', ''],
      ['subtitle', 'TEXT', ''],
      ['difficulty', 'TEXT', ''],
      ['time_limit_minutes', 'INTEGER', ''],
      ['payload', 'TEXT', ''],
      ['audio_url', 'TEXT', ''],
      ['youtube_id', 'TEXT', ''],
      ['created_at', 'TEXT', ''],
    ],
  },
  attempts: {
    fields: [
      ['id', 'TEXT', 'PK'],
      ['user_id', 'TEXT', 'FK'],
      ['test_id', 'TEXT', 'FK'],
      ['score', 'REAL', ''],
      ['band', 'REAL', ''],
      ['answers', 'TEXT', ''],
      ['time_taken_seconds', 'INTEGER', ''],
      ['created_at', 'TEXT', ''],
    ],
  },
  centers: {
    fields: [
      ['id', 'TEXT', 'PK'],
      ['name', 'TEXT', ''],
      ['address', 'TEXT', ''],
      ['city', 'TEXT', ''],
      ['lat', 'REAL', ''],
      ['lng', 'REAL', ''],
      ['description', 'TEXT', ''],
      ['price_bdt', 'INTEGER', ''],
      ['seats', 'INTEGER', ''],
      ['image_url', 'TEXT', ''],
      ['created_at', 'TEXT', ''],
    ],
  },
  bookings: {
    fields: [
      ['id', 'TEXT', 'PK'],
      ['user_id', 'TEXT', 'FK'],
      ['center_id', 'TEXT', 'FK'],
      ['date', 'TEXT', ''],
      ['time_slot', 'TEXT', ''],
      ['test_type', 'TEXT', ''],
      ['notes', 'TEXT', ''],
      ['status', 'TEXT', ''],
      ['created_at', 'TEXT', ''],
    ],
  },
};

// Domain grouping, in display order within each column.
const columnGroups = [
  ['users', 'sessions', 'verification_codes', 'uploads'],
  ['posts', 'comments', 'reactions', 'ratings'],
  ['lessons', 'lesson_progress', 'practice_tests', 'attempts'],
  ['centers', 'bookings'],
];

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

function readSchema() {
  const sql = readFileSync(resolve('server/schema.sql'), 'utf8');
  const tables = {};
  const tablePattern = /CREATE TABLE IF NOT EXISTS\s+([a-z_][a-z0-9_]*)\s*\(([\s\S]*?)\n\);/gi;
  for (const match of sql.matchAll(tablePattern)) {
    const [, table, body] = match;
    const columns = [];
    for (const rawLine of body.split('\n')) {
      const line = rawLine.trim();
      if (!line) continue;
      if (/^(UNIQUE|PRIMARY\s+KEY|FOREIGN\s+KEY|CHECK|CONSTRAINT)\b/i.test(line)) continue;
      const column = line.match(/^([a-z_][a-z0-9_]*)\s+([A-Za-z]+)/i);
      if (!column) continue;
      columns.push({ name: column[1], type: column[2].toUpperCase() });
    }
    tables[table] = columns;
  }
  return tables;
}

// Fail the build instead of shipping a stale diagram if schema.sql changes.
function validateAgainstSchema() {
  const schema = readSchema();
  const schemaTables = Object.keys(schema);
  const mappedTables = Object.keys(entities);

  if (schemaTables.length !== entityCount) {
    throw new Error(`ERD map has ${entityCount} entities but server/schema.sql has ${schemaTables.length} tables.`);
  }

  for (const table of schemaTables) {
    if (!entities[table]) throw new Error(`ERD map is missing table "${table}".`);
    const expected = schema[table];
    const actual = entities[table].fields;
    if (actual.length !== expected.length) {
      throw new Error(`ERD map for "${table}" has ${actual.length} columns; schema has ${expected.length}.`);
    }
    expected.forEach((column, index) => {
      const [name, type] = actual[index];
      if (name !== column.name) {
        throw new Error(`ERD map for "${table}" column ${index + 1} is "${name}"; schema has "${column.name}".`);
      }
      if (type !== column.type) {
        throw new Error(`ERD map for "${table}.${name}" is ${type}; schema has ${column.type}.`);
      }
    });
  }

  for (const table of mappedTables) {
    if (!schema[table]) throw new Error(`ERD map has unknown table "${table}".`);
  }

  const grouped = columnGroups.flat();
  if (grouped.length !== entityCount || new Set(grouped).size !== entityCount) {
    throw new Error('Column groups must contain every entity exactly once.');
  }
  for (const [source, target] of relationships) {
    if (!entities[source] || !entities[target]) {
      throw new Error(`Relationship ${source} -> ${target} references an unknown entity.`);
    }
  }

  const columnCount = schemaTables.reduce((total, table) => total + schema[table].length, 0);
  console.log(`Schema check: ${schemaTables.length} tables, ${columnCount} columns match server/schema.sql.`);
}

const entityCount = Object.keys(entities).length;
validateAgainstSchema();

function boxHeight(entity) {
  return HEADER_H
    + entity.fields.length * ROW_H
    + (entity.uniques?.length ?? 0) * UNIQUE_ROW_H
    + BOX_PAD_BOTTOM;
}

// Lay out each column top-down, then size the canvas to the content.
const layout = {};
let maxBottom = COL_START_Y;
columnGroups.forEach((names, column) => {
  let y = COL_START_Y;
  for (const name of names) {
    const entity = {
      ...entities[name],
      column,
      x: COL_X[column],
      y,
      width: BOX_W,
    };
    entity.height = boxHeight(entity);
    layout[name] = entity;
    y += entity.height + ROW_GAP;
    maxBottom = Math.max(maxBottom, entity.y + entity.height);
  }
});
const H = Math.max(MIN_H, maxBottom + FOOTER_SPACE);

function escapeXml(value) {
  return String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function keyLabel(key) {
  return key.split(',').join(' ');
}

function keyWidth(key) {
  return key.includes(',') ? 38 : 22;
}

function keyFill(key) {
  return key.includes('PK') ? '#FFE7B3' : '#E7EAF0';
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
  const subtitle = `${entityCount} entities · SQLite · ${new Date().toISOString().slice(0, 10)} · PK primary key · FK foreign key · UQ unique`;
  parts.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="IELTS Prep BD entity relationship diagram">`);
  parts.push(`<defs><marker id="arrow" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto"><path d="M0,0 L8,4 L0,8 Z" fill="#8E8068"/></marker></defs>`);
  parts.push(`<rect width="${W}" height="${H}" fill="#F6F1E7"/>`);
  parts.push(`<text x="40" y="58" font-family="Georgia, serif" font-size="30" font-weight="600" fill="#1C1B18">IELTS Prep BD — Entity Relationship Diagram</text>`);
  parts.push(`<text x="40" y="84" font-family="Helvetica, Arial, sans-serif" font-size="12" fill="#6B6459">${subtitle}</text>`);

  for (const [source, target] of relationships) {
    const { d } = pathFor(source, target);
    parts.push(`<path d="${d}" fill="none" stroke="#B4A68F" stroke-width="1.15" marker-end="url(#arrow)"/>`);
  }

  for (const [name, entity] of Object.entries(layout)) {
    const { x, y, width, height, fields, uniques = [] } = entity;
    parts.push(`<rect x="${x}" y="${y}" width="${width}" height="${height}" rx="10" fill="#FFFCF6" stroke="#DED4C4"/>`);
    parts.push(`<rect x="${x}" y="${y}" width="${width}" height="34" rx="10" fill="#243044"/>`);
    parts.push(`<rect x="${x}" y="${y + 24}" width="${width}" height="10" fill="#243044"/>`);
    parts.push(`<text x="${x + 14}" y="${y + 22}" font-family="Helvetica, Arial, sans-serif" font-size="13" font-weight="700" fill="#FFFCF6">${escapeXml(name)}</text>`);
    fields.forEach(([field, type, key], index) => {
      const rowY = y + HEADER_H + index * ROW_H + 14;
      if (key) {
        const badgeWidth = keyWidth(key);
        parts.push(`<rect x="${x + 12}" y="${rowY - 10}" width="${badgeWidth}" height="14" rx="3" fill="${keyFill(key)}"/>`);
        parts.push(`<text x="${x + 12 + badgeWidth / 2}" y="${rowY + 1}" text-anchor="middle" font-family="Helvetica, Arial, sans-serif" font-size="8" font-weight="700" fill="#1C1B18">${escapeXml(keyLabel(key))}</text>`);
      }
      parts.push(`<text x="${x + (key ? keyWidth(key) + 20 : 14)}" y="${rowY}" font-family="Helvetica, Arial, sans-serif" font-size="10.5" fill="#1C1B18">${escapeXml(field)}</text>`);
      parts.push(`<text x="${x + width - 14}" y="${rowY}" text-anchor="end" font-family="Helvetica, Arial, sans-serif" font-size="8.5" fill="#8A8071">${escapeXml(type)}</text>`);
    });
    const uniqueTop = y + HEADER_H + fields.length * ROW_H + 4;
    uniques.forEach((group, index) => {
      const rowY = uniqueTop + index * UNIQUE_ROW_H;
      parts.push(`<rect x="${x + 12}" y="${rowY}" width="22" height="14" rx="3" fill="#E7EAF0"/>`);
      parts.push(`<text x="${x + 23}" y="${rowY + 11}" text-anchor="middle" font-family="Helvetica, Arial, sans-serif" font-size="8" font-weight="700" fill="#1C1B18">UQ</text>`);
      parts.push(`<text x="${x + 42}" y="${rowY + 11}" font-family="Helvetica, Arial, sans-serif" font-size="8.5" fill="#8A8071">(${escapeXml(group.join(', '))})</text>`);
    });
  }

  parts.push(`<text x="40" y="${H - 24}" font-family="Helvetica, Arial, sans-serif" font-size="10" fill="#6B6459">Relationships are 1:N. comments.parent_id is a self-reference. reactions/ratings target polymorphically via (target_type, target_id); those target arrows are logical. UQ on a field is single-column; composite UNIQUE constraints are listed inside each entity.</text>`);
  parts.push('</svg>');
  return parts.join('');
}

function pdfDocument(file) {
  const doc = new PDFDocument({ size: 'A3', layout: 'landscape', margin: 24, info: { Title: 'IELTS Prep BD ERD', Author: 'IELTS Prep BD' } });
  const stream = createWriteStream(file);
  doc.pipe(stream);
  const scale = Math.min((doc.page.width - 48) / W, (doc.page.height - 48) / H);
  const subtitle = `${entityCount} entities · SQLite · ${new Date().toISOString().slice(0, 10)} · PK primary key · FK foreign key · UQ unique`;
  doc.save();
  doc.translate(24, 24);
  doc.scale(scale);
  doc.rect(0, 0, W, H).fill('#F6F1E7');
  doc.font('Helvetica-Bold').fontSize(30).fillColor('#1C1B18').text('IELTS Prep BD — Entity Relationship Diagram', 40, 34, { width: W - 80, height: H });
  doc.font('Helvetica').fontSize(12).fillColor('#6B6459').text(subtitle, 40, 70, { width: W - 80, height: H });

  for (const [source, target] of relationships) {
    const { x1, y1, x2, y2 } = anchors(source, target);
    if (layout[source].column === layout[target].column) {
      const midY = (y1 + y2) / 2;
      doc.moveTo(x1, y1).lineTo(x1, midY).lineTo(x2, midY).lineTo(x2, y2).strokeColor('#B4A68F').lineWidth(1.1).stroke();
      doc.moveTo(x2, y2).lineTo(x2 - 3.5, y2 - 7).lineTo(x2 + 3.5, y2 - 7).closePath().fill('#8E8068');
    } else {
      const midX = (x1 + x2) / 2;
      doc.moveTo(x1, y1).lineTo(midX, y1).lineTo(midX, y2).lineTo(x2, y2).strokeColor('#B4A68F').lineWidth(1.1).stroke();
      const direction = x2 > x1 ? 1 : -1;
      doc.moveTo(x2, y2).lineTo(x2 - 7 * direction, y2 - 3.5).lineTo(x2 - 7 * direction, y2 + 3.5).closePath().fill('#8E8068');
    }
  }

  for (const [name, entity] of Object.entries(layout)) {
    const { x, y, width, height, fields, uniques = [] } = entity;
    doc.roundedRect(x, y, width, height, 10).fillAndStroke('#FFFCF6', '#DED4C4');
    doc.rect(x, y, width, HEADER_H).fill('#243044');
    doc.rect(x, y + 24, width, 10).fill('#243044');
    doc.font('Helvetica-Bold').fontSize(13).fillColor('#FFFCF6').text(name, x + 14, y + 10, { width: width - 28, height: H });
    fields.forEach(([field, type, key], index) => {
      const rowY = y + HEADER_H + index * ROW_H + 4;
      if (key) {
        const badgeWidth = keyWidth(key);
        doc.roundedRect(x + 12, rowY, badgeWidth, 14, 3).fill(keyFill(key));
        doc.font('Helvetica-Bold').fontSize(7.5).fillColor('#1C1B18').text(keyLabel(key), x + 12, rowY + 3, { width: badgeWidth, align: 'center', height: H });
      }
      doc.font('Helvetica').fontSize(10.5).fillColor('#1C1B18').text(field, x + (key ? keyWidth(key) + 20 : 14), rowY + 2, { width: width - (key ? keyWidth(key) + 32 : 28), height: H });
      doc.font('Helvetica').fontSize(8).fillColor('#8A8071').text(type, x + width - 110, rowY + 3, { width: 96, align: 'right', height: H });
    });
    const uniqueTop = y + HEADER_H + fields.length * ROW_H + 4;
    uniques.forEach((group, index) => {
      const rowY = uniqueTop + index * UNIQUE_ROW_H;
      doc.roundedRect(x + 12, rowY, 22, 14, 3).fill('#E7EAF0');
      doc.font('Helvetica-Bold').fontSize(7.5).fillColor('#1C1B18').text('UQ', x + 12, rowY + 3, { width: 22, align: 'center', height: H });
      doc.font('Helvetica').fontSize(8.5).fillColor('#8A8071').text(`(${group.join(', ')})`, x + 42, rowY + 3, { width: width - 56, height: H });
    });
  }
  doc.font('Helvetica').fontSize(10).fillColor('#6B6459').text('Relationships are 1:N. comments.parent_id is a self-reference. reactions/ratings target polymorphically via (target_type, target_id); those target arrows are logical. UQ on a field is single-column; composite UNIQUE constraints are listed inside each entity.', 40, H - 34, { width: W - 80, height: H });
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
console.log(`Wrote docs/ERD.svg, docs/ERD.pdf, public/ERD.svg, public/ERD.pdf (${entityCount} entities, ${H}px canvas)`);
