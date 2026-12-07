import { Router } from 'express';
import PDFDocument from 'pdfkit';
import { requireAuth } from '../auth';
import { all, get } from '../db';

const router = Router();

const INK = '#1C1B18';
const MUTED = '#6B6459';
const RULE = '#DED4C4';
const MARIGOLD = '#E3A008';
const PAPER = '#FFFCF6';
const INDIGO = '#243044';

function roundBand(value: number) {
  return Math.round(value * 2) / 2;
}

router.get('/progress.pdf', requireAuth, (req, res) => {
  const user = req.user!;
  const attempts = all<Record<string, any>>(
    `SELECT a.*, pt.title AS test_title, pt.kind
     FROM attempts a JOIN practice_tests pt ON pt.id = a.test_id
     WHERE a.user_id = ? ORDER BY a.created_at DESC`,
    user.id,
  );
  const latest = new Map<string, number>();
  for (const attempt of attempts) {
    if (!latest.has(attempt.kind)) latest.set(attempt.kind, Number(attempt.band));
  }
  const skills = ['READING', 'LISTENING', 'WRITING', 'SPEAKING'];
  const bands = skills.map((skill) => latest.get(skill) ?? 0).filter((band) => band > 0);
  const overall = bands.length ? roundBand(bands.reduce((sum, band) => sum + band, 0) / bands.length) : 0;
  const counts = {
    posts: Number(get<{ c: number }>('SELECT COUNT(*) AS c FROM posts WHERE user_id = ?', user.id)?.c || 0),
    comments: Number(get<{ c: number }>('SELECT COUNT(*) AS c FROM comments WHERE user_id = ?', user.id)?.c || 0),
    uploads: Number(get<{ c: number }>('SELECT COUNT(*) AS c FROM uploads WHERE user_id = ?', user.id)?.c || 0),
    bookings: Number(get<{ c: number }>('SELECT COUNT(*) AS c FROM bookings WHERE user_id = ?', user.id)?.c || 0),
  };

  const doc = new PDFDocument({ size: 'A4', margin: 48, info: { Title: 'IELTS Prep BD Progress Report', Author: 'IELTS Prep BD' } });
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="ielts-progress-${user.username}.pdf"`);
  doc.pipe(res);

  const pageWidth = doc.page.width - 96;
  const left = 48;

  doc.rect(0, 0, doc.page.width, 132).fill(PAPER);
  doc.fillColor(MUTED).font('Helvetica-Bold').fontSize(9).text('IELTS PREP BD', left, 48, { characterSpacing: 2 });
  doc.fillColor(INK).font('Helvetica-Bold').fontSize(26).text('Candidate Progress Report', left, 66);
  doc.fillColor(MUTED).font('Helvetica').fontSize(9).text(`Generated ${new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}`, left, 100);
  doc.moveTo(left, 132).lineTo(left + pageWidth, 132).strokeColor(RULE).lineWidth(1).stroke();

  let y = 156;
  doc.fillColor(INK).font('Helvetica-Bold').fontSize(14).text(user.displayName, left, y);
  doc.fillColor(MUTED).font('Helvetica').fontSize(9).text(`@${user.username}  ·  ${user.city}  ·  Target band ${user.targetBand.toFixed(1)}`, left, y + 20);
  if (user.examDate) {
    doc.text(`Exam date ${user.examDate}`, left, y + 34);
  }

  doc.fillColor(INK).font('Helvetica-Bold').fontSize(11).text('OVERALL BAND', left + pageWidth - 150, y, { width: 150, align: 'right' });
  doc.fillColor(MARIGOLD).font('Helvetica-Bold').fontSize(38).text(overall ? overall.toFixed(1) : '—', left + pageWidth - 150, y + 14, { width: 150, align: 'right' });
  y += 72;

  doc.fillColor(INK).font('Helvetica-Bold').fontSize(12).text('Latest band by skill', left, y);
  y += 20;
  for (const skill of skills) {
    const band = latest.get(skill) ?? 0;
    doc.fillColor(MUTED).font('Helvetica-Bold').fontSize(8).text(skill, left, y, { width: 74 });
    doc.roundedRect(left + 80, y + 1, pageWidth - 130, 8, 4).fill('#F1EBDD');
    if (band > 0) {
      doc.roundedRect(left + 80, y + 1, Math.max(8, ((pageWidth - 130) * band) / 9), 8, 4).fill(INDIGO);
    }
    doc.fillColor(INK).font('Helvetica-Bold').fontSize(9).text(band ? band.toFixed(1) : '—', left + pageWidth - 42, y, { width: 42, align: 'right' });
    y += 18;
  }

  y += 14;
  doc.fillColor(INK).font('Helvetica-Bold').fontSize(12).text('Recent attempts', left, y);
  y += 18;
  doc.rect(left, y, pageWidth, 20).fill('#F1EBDD');
  doc.fillColor(MUTED).font('Helvetica-Bold').fontSize(8);
  doc.text('DATE', left + 8, y + 6);
  doc.text('TEST', left + 80, y + 6);
  doc.text('BAND', left + pageWidth - 54, y + 6, { width: 46, align: 'right' });
  y += 20;

  const rows = attempts.slice(0, 10);
  if (rows.length === 0) {
    doc.fillColor(MUTED).font('Helvetica').fontSize(9).text('No attempts recorded yet.', left + 8, y + 8);
    y += 24;
  }
  for (const attempt of rows) {
    const date = new Date(attempt.created_at).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' });
    doc.fillColor(MUTED).font('Helvetica').fontSize(8).text(date, left + 8, y + 6);
    doc.fillColor(INK).text(String(attempt.test_title).slice(0, 62), left + 80, y + 6);
    doc.fillColor(INK).font('Helvetica-Bold').text(Number(attempt.band).toFixed(1), left + pageWidth - 54, y + 6, { width: 46, align: 'right' });
    doc.moveTo(left, y + 20).lineTo(left + pageWidth, y + 20).strokeColor(RULE).lineWidth(0.5).stroke();
    y += 20;
    if (y > doc.page.height - 140) {
      doc.addPage();
      y = 56;
    }
  }

  y += 12;
  doc.fillColor(INK).font('Helvetica-Bold').fontSize(12).text('Study activity', left, y);
  y += 18;
  const activity = [
    ['Community posts', counts.posts],
    ['Comments written', counts.comments],
    ['Files uploaded', counts.uploads],
    ['Center bookings', counts.bookings],
  ];
  for (const [label, value] of activity) {
    doc.fillColor(MUTED).font('Helvetica').fontSize(9).text(String(label), left, y);
    doc.fillColor(INK).font('Helvetica-Bold').text(String(value), left + pageWidth - 40, y, { width: 40, align: 'right' });
    y += 16;
  }

  doc.fillColor(MUTED).font('Helvetica').fontSize(7).text(
    'Generated by IELTS Prep BD. Bands are based on recorded practice attempts and are not an official IELTS result.',
    left,
    doc.page.height - 66,
    { width: pageWidth, align: 'center' },
  );
  doc.end();
});

export default router;
