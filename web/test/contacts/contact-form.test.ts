import { describe, expect, it } from 'vitest';
import {
  formProblems,
  formValuesOf,
  inputOf,
  patchFrom,
  textRow,
} from '../../src/features/contacts/contact-form';
import { writtenDate } from '../../src/features/person/date-dialog';
import { contact } from '../support/contacts-app';

describe('the form', () => {
  it('starts with a mobile and a personal email, and drops what stays empty', () => {
    const values = formValuesOf(undefined, { firstName: 'Ada', email: 'ada@example.com' });
    expect(values.rows).toMatchObject([
      { list: 'phones', type: 'mobile', value: '' },
      { list: 'emails', type: 'home', value: 'ada@example.com' },
    ]);
    expect(inputOf(values)).toMatchObject({
      firstName: 'Ada',
      phones: [],
      emails: [{ address: 'ada@example.com', type: 'home', label: null }],
    });
  });

  it('wants a first name, a real email and a number with a digit', () => {
    const rows = [textRow('emails', 'nope'), textRow('phones', 'call me')];
    const problems = formProblems({ ...formValuesOf(), rows });
    expect([...problems.values()].map((found) => found.problem)).toEqual([
      'firstName',
      'email',
      'phone',
    ]);
  });

  it('sends only what changed, a birthday among the dates', () => {
    const { data } = contact({
      birthday: '--03-17',
      dates: [{ date: '1962-06-12', type: 'anniversary', label: null }],
    });
    const values = formValuesOf(data);
    expect(patchFrom(data, inputOf(values))).toEqual({});
    expect(patchFrom(data, inputOf({ ...values, nickname: 'Amazing' }))).toEqual({
      nickname: 'Amazing',
    });
  });

  it('writes a date with or without its year', () => {
    expect(writtenDate('29', 2, '')).toEqual({ date: '--02-29' });
    expect(writtenDate('3', 11, '1950')).toEqual({ date: '1950-11-03' });
    expect(writtenDate('29', 2, '2026')).toEqual({ problem: 'date' });
    expect(writtenDate('1', 1, '95')).toEqual({ problem: 'year' });
  });
});
