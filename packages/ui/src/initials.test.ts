import { describe, expect, it } from 'vitest';
import { initialsOf } from './initials.js';

describe('initialsOf', () => {
  it('skips punctuation instead of using it as an initial', () => {
    // Settings > Account showed "U(" for the seed user "Usuario (seed)".
    expect(initialsOf('Usuario (seed)')).toBe('US');
  });

  it('takes the first letter of the first two words', () => {
    expect(initialsOf('ada lovelace byron')).toBe('AL');
  });

  it('uses one letter for a single word such as an email', () => {
    expect(initialsOf('user@sofee.dev')).toBe('U');
  });

  it('handles letters outside ASCII', () => {
    expect(initialsOf('Ángela Ñúñez')).toBe('ÁÑ');
  });

  it('is empty for an empty name', () => {
    expect(initialsOf('   ')).toBe('');
  });
});
