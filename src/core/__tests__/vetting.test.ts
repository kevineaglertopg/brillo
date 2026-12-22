import { describe, expect, it } from 'vitest';
import { CONDUCT_QUIZ, gradeQuiz } from '../conduct-quiz';
import { damagePolicy, OUTCOMES } from '../damage-policy';
import { backgroundExpired, VETTING_STEPS, vettingStatus, type VettingProfile } from '../vetting';

const base: VettingProfile = {
  id_verified: true,
  selfie_verified: true,
  background_checked: true,
  background_checked_at: '2026-06-01',
  minors_registry_checked: true,
  references_checked: true,
  training_passed_at: '2026-06-02T12:00:00Z',
  payout_ready: true,
};

describe('vetting', () => {
  it('five required steps; the certificate is optional and only adds a badge that expires after 12 months', () => {
    const now = new Date('2026-12-22T12:00:00Z');
    expect(vettingStatus(base, true, now)).toMatchObject({ allDone: true, doneCount: 5, requiredCount: 5, recordChecked: true, expired: false });
    expect(vettingStatus(base, false, now).allDone).toBe(false);
    // without the certificate the cleaner is still fully verified, just without the badge
    expect(vettingStatus({ ...base, background_checked: false, background_checked_at: null }, true, now)).toMatchObject({ allDone: true, recordChecked: false });
    const later = new Date('2027-06-02T12:00:00Z');
    const s = vettingStatus(base, true, later);
    expect(s).toMatchObject({ expired: true, recordChecked: false, allDone: true });
    // legacy rows without a date are not treated as expired
    expect(backgroundExpired({ background_checked_at: null }, later)).toBe(false);
  });

  it('every step has both languages and says what is kept', () => {
    for (const s of VETTING_STEPS) for (const l of ['es', 'en'] as const) expect(s[l].title && s[l].detail && s[l].keeps).toBeTruthy();
  });
});

describe('conduct quiz', () => {
  it('only all right answers pass', () => {
    const right = Object.fromEntries(CONDUCT_QUIZ.map((q) => [q.id, String(q.answer)]));
    expect(gradeQuiz(right)).toEqual([]);
    expect(gradeQuiz({ ...right, broken: '1' })).toEqual(['broken']);
    expect(gradeQuiz({})).toHaveLength(CONDUCT_QUIZ.length);
    for (const q of CONDUCT_QUIZ) expect(q.es.options).toHaveLength(q.en.options.length);
  });
});

describe('damage policy', () => {
  it('has the same rows in both languages and shows the cap', () => {
    const es = damagePolicy('es', 300000);
    expect(damagePolicy('en', 300000)).toHaveLength(es.length);
    expect(es[0].client).toContain('$300.000');
    // never promise insurance that does not exist
    expect(JSON.stringify(es)).not.toMatch(/seguro/i);
    expect(Object.keys(OUTCOMES)).toContain('theft');
  });
});
