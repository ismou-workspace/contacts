/*
 * Reading and writing files of contacts. Apart from the type, so that whoever only needs it
 * never loads the parsers.
 */

export { readCsv } from './csv.ts';
export type { ReadContact, ReadContacts } from './read-contact.ts';
export { readVcards, type VcardContact, vcardOf } from './vcard.ts';
