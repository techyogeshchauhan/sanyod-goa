import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { NATURES } from '@shared/constants';
import type { Nature, RecommendedCourse } from '@shared/types/course';
import { matching, QUIZZES, score, type QuizId } from '@/pages/personality/scoring';
import type { PersonalityTexts } from '@/pages/personality/texts';
import en from '@/pages/personality/texts/en.json';
import hi from '@/pages/personality/texts/hi.json';

const TEXTS = { hi, en } as unknown as Record<'hi' | 'en', PersonalityTexts>;
const quizzes = Object.keys(QUIZZES) as QuizId[];
/** 21 answers with the given points per nature. */
const sheet = (points: Partial<Record<Nature, number>>) => Object.entries(points).flatMap(([n, times]) => Array.from({ length: times }, () => n as Nature));

describe('texts', () => {
  it('have the same parts in both languages', () => {
    const shape = (x: unknown): unknown => (typeof x === 'string' ? 'text' : Array.isArray(x) ? x.map(shape) : Object.fromEntries(Object.entries(x as object).map(([k, v]) => [k, shape(v)])));
    expect(shape(hi)).toEqual(shape(en));
  });

  it('are complete, and each in its own language', () => {
    const all = (x: unknown): string[] => (typeof x === 'string' ? [x] : Object.values(x as object).flatMap(all));
    for (const text of all(en)) expect(text).toMatch(/^[^ऀ-ॿ]+$/);
    for (const text of all(hi)) expect(text).toMatch(/[ऀ-ॿ]/);
    for (const t of Object.values(TEXTS)) {
      for (const quiz of quizzes) {
        expect(t[quiz].questions).toHaveLength(21);
        for (const q of t[quiz].questions) expect(new Set(q.options).size).toBe(3);
        const [a, b, c] = QUIZZES[quiz];
        expect(Object.keys(t[quiz].results).sort()).toEqual([a, b, c, `${a}-${b}`, `${a}-${c}`, `${b}-${c}`, 'balanced'].sort());
      }
      for (const n of NATURES) expect(t.natures[n].advice.length, n).toBeGreaterThan(0);
      expect([t.stars.rashis.length, t.stars.nakshatras.length, Object.keys(t.stars.lords).length]).toEqual([12, 27, 9]);
    }
  });

  it('belong to drawings that exist', () => {
    for (const n of NATURES) expect(existsSync(`public/images/personality/${n}.webp`), n).toBe(true);
    for (const n of QUIZZES.physical) expect(existsSync(`public/images/personality/${n}-top.webp`), n).toBe(true);
  });
});

describe('score', () => {
  it('names the nature with most answers', () => {
    const s = score('physical', sheet({ vata: 5, pitta: 12, kapha: 4 }));
    expect(s).toMatchObject({ top: ['pitta'], key: 'pitta' });
    expect(s.shares).toEqual([
      { nature: 'vata', points: 5, percent: 24 },
      { nature: 'pitta', points: 12, percent: 57 },
      { nature: 'kapha', points: 4, percent: 19 },
    ]);
  });

  it('names both when two are equal, whatever was answered first', () => {
    expect(score('physical', sheet({ kapha: 9, vata: 9, pitta: 3 }))).toMatchObject({ top: ['vata', 'kapha'], key: 'vata-kapha' });
    expect(score('emotions', sheet({ tamas: 8, rajas: 8, sattva: 5 }))).toMatchObject({ top: ['rajas', 'tamas'], key: 'rajas-tamas' });
  });

  it('calls three equal natures balanced', () => {
    expect(score('emotions', sheet({ tamas: 7, rajas: 7, sattva: 7 }))).toMatchObject({ top: ['sattva', 'rajas', 'tamas'], key: 'balanced' });
  });

  it('never shows NaN, not even without answers', () => {
    expect(score('physical', [null, null]).shares.map((s) => s.percent)).toEqual([0, 0, 0]);
  });
});

describe('matching', () => {
  const entry = (slug: string, recommendedFor: Nature[], ...lessons: Nature[][]) =>
    ({ course: { id: slug, slug }, recommendedFor, lessons: lessons.map((l, i) => ({ id: `${slug}-${i}`, recommendedFor: l })) }) as unknown as RecommendedCourse;
  const all = [entry('book', ['sattva']), entry('health', ['vata', 'pitta', 'kapha'], ['vata'], ['vata', 'pitta'], ['kapha']), entry('mind', [], ['rajas'], ['tamas'], ['tamas', 'sattva'])];
  const found = (natures: Nature[], isBalanced = false) => matching(all, natures, isBalanced).map((r) => `${r.course.slug}:${r.lessons.map((l) => l.id.at(-1)).join('')}`);

  it('takes the courses and lessons of the result only', () => {
    expect(found(['pitta'])).toEqual(['health:1']);
    expect(found(['vata', 'kapha'])).toEqual(['health:012']);
    expect(found(['rajas'])).toEqual(['mind:0']);
  });

  it('puts the course with most lessons first', () => expect(found(['sattva'])).toEqual(['mind:2', 'book:']));

  it('shows a balanced result the courses without single lessons', () => {
    expect(found(['vata', 'pitta', 'kapha'], true)).toEqual(['health:']);
    expect(found(['sattva', 'rajas', 'tamas'], true)).toEqual(['mind:', 'book:']);
  });

  it('finds nothing where nothing was chosen', () => expect(matching([], ['vata'], false)).toEqual([]));
});
