import { NextRequest, NextResponse } from 'next/server';
import connect from '../../lib/mongodb';
import mongoose from 'mongoose';
import fs from 'fs';
import path from 'path';

// Простий Levenshtein distance
function levenshtein(a: string, b: string) {
  if (a.length === 0) return b.length;
  if (b.length === 0) return a.length;
  const matrix = [];
  let i;
  for (i = 0; i <= b.length; i++) {
    matrix[i] = [i];
  }
  let j;
  for (j = 0; j <= a.length; j++) {
    matrix[0][j] = j;
  }
  for (i = 1; i <= b.length; i++) {
    for (j = 1; j <= a.length; j++) {
      if (b.charAt(i - 1) === a.charAt(j - 1)) {
        matrix[i][j] = matrix[i - 1][j - 1];
      } else {
        matrix[i][j] = Math.min(
          matrix[i - 1][j - 1] + 1, // заміна
          matrix[i][j - 1] + 1,     // вставка
          matrix[i - 1][j] + 1      // видалення
        );
      }
    }
  }
  return matrix[b.length][a.length];
}

function normalize(str: string) {
  return (str || "").toLowerCase().replace(/[^а-яa-z0-9\s]/gi, '').replace(/\s+/g, ' ').trim();
}

function getStopwordsSet(): Set<string> {
  try {
    const stopwordsPath = path.resolve(process.cwd(), 'app/lib/stopwords.json');
    const arr = JSON.parse(fs.readFileSync(stopwordsPath, 'utf8'));
    return new Set((arr || []).map((w: string) => w.toLowerCase()));
  } catch {
    return new Set();
  }
}

export async function POST(req: NextRequest) {
  const { input } = await req.json();
  if (!input || typeof input !== 'string') {
    return NextResponse.json({ ok: false, error: 'No input' }, { status: 400 });
  }
  await connect();
  const db = mongoose.connection.db;
  if (!db) {
    return NextResponse.json({ ok: false, error: 'MongoDB connection error' }, { status: 500 });
  }
  const collection = db.collection('parse_cases');
  const allCases = await collection.find({}).toArray();

  const stopWords = getStopwordsSet();

  // --- Пошук шаблону ---
  function getTemplateStructure(input: string, final: any): string[] {
    const lines = input.split(/\r?\n/).map((l: string) => l.trim()).filter(Boolean);
    const fields = ['phone','name','city','np'];
    return lines.map((line: string) => {
      // Вибираємо лише ті слова, які не є службовими
      const words = line.split(/\s+/).filter(Boolean).filter(w => !stopWords.has(w.toLowerCase()));
      for (const f of fields) {
        if (final && final[f] && typeof final[f] === 'string' && final[f].length > 0 && words.join(' ').includes(final[f])) {
          return f;
        }
      }
      return '';
    });
  }
  const inputLines = input.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  // Шукаємо кейс з такою ж структурою шаблону
  let templateMatch = null;
  for (const c of allCases) {
    if (Array.isArray(c.template) && c.template.length === inputLines.length) {
      // Для MVP: точний збіг шаблону
      const inputTemplate = getTemplateStructure(input, c.final);
      if (JSON.stringify(c.template) === JSON.stringify(inputTemplate)) {
        templateMatch = c;
        break;
      }
    }
  }
  if (templateMatch) {
    return NextResponse.json({ ok: true, case: templateMatch, score: 1, template: true });
  }

  // --- Fuzzy search по всьому тексту (як було) ---
  const normInput = normalize(input);
  let best = null;
  let bestScore = 0;
  let bestDist = Infinity;
  for (const c of allCases) {
    const normCase = normalize(c.input);
    const maxLen = Math.max(normInput.length, normCase.length);
    if (maxLen === 0) continue;
    const dist = levenshtein(normInput, normCase);
    const score = 1 - dist / maxLen;
    if (score > bestScore || (score === bestScore && dist < bestDist)) {
      best = c;
      bestScore = score;
      bestDist = dist;
    }
  }
  if (best && bestScore >= 0.8) {
    return NextResponse.json({ ok: true, case: best, score: bestScore });
  }
  return NextResponse.json({ ok: false, case: null, score: bestScore });
} 
