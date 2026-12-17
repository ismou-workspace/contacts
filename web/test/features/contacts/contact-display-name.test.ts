import { describe, expect, it } from 'vitest';
import {
  contactDisplayName,
  contactFullName,
} from '../../../src/features/contacts/contact-display-name';

describe('contact names', () => {
  it('names a contact in lists by its first and last names', () => {
    expect(contactDisplayName({ firstName: 'Grace', lastName: 'Hopper' })).toBe('Grace Hopper');
    expect(contactDisplayName({ firstName: 'Grace', lastName: '' })).toBe('Grace');
  });

  it('titles its page by every part of the name present', () => {
    expect(
      contactFullName({
        prefix: 'Dr',
        firstName: 'Grace',
        middleName: 'Brewster',
        lastName: 'Hopper',
        suffix: null,
      }),
    ).toBe('Dr Grace Brewster Hopper');
    expect(
      contactFullName({
        prefix: null,
        firstName: 'Grace',
        middleName: null,
        lastName: '',
        suffix: 'PhD',
      }),
    ).toBe('Grace PhD');
  });
});
