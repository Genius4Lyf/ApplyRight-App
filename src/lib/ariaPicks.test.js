import { describe, expect, it } from 'vitest';
import { choosePicks, readAloudInstruction } from './ariaPicks';

describe('choosePicks', () => {
  it('returns nothing for no bullets', () => {
    expect(choosePicks([], [])).toEqual([]);
  });

  it('picks the writer’s first two when nothing sets them apart', () => {
    expect(choosePicks([], ['a', 'b', 'c', 'd'])).toEqual([0, 1]);
  });

  it('prefers bullets that meet more job requirements, then more evidence', () => {
    const details = [
      { evidence: [{}], requirements: [] },
      { evidence: [{}, {}], requirements: [] },
      { evidence: [{}], requirements: [{ id: 'r1' }] },
      { evidence: [{}, {}, {}], requirements: [] },
    ];
    expect(choosePicks(details, ['a', 'b', 'c', 'd'])).toEqual([2, 3]);
  });

  it('never picks more than were written', () => {
    expect(choosePicks([{}], ['only'])).toEqual([0]);
  });
});

describe('readAloudInstruction', () => {
  it('lists the lines in order and says the interview is over', () => {
    const text = readAloudInstruction(['Taught maths.', 'Set weekly tests.'], { picks: true });
    expect(text).toContain('1. Taught maths.');
    expect(text).toContain('2. Set weekly tests.');
    expect(text).toContain('interview is over');
    expect(text).toContain('why these are the strongest');
  });

  it('is empty when there is nothing to read', () => {
    expect(readAloudInstruction([])).toBe('');
  });
});
