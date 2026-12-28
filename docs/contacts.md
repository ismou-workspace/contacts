# Contacts

The contacts app provides `contacts.contact` and shows the contacts of every provider in one place.

## A contact

What a phone's address book holds: every part of the name (title, middle name, suffix, nickname, phonetic names), several emails, phones, addresses, websites, dates and relations, each with its kind (Work, Mobile… or custom words), a company with its department and job title, a birthday (and other dates) whose year may be left out (`--MM-DD`), a note, and a photo or a generated face. A list holds 20 values at most. `fullName` is written by the provider.

- An input is the whole contact: a field left out is emptied. An `update` is a patch of what changed, so two people correcting two lines don't erase each other.
- `favorite` is the reader's own: each account has its favourites, its own contacts or not, set with the `star` operation, which needs `read` only.
- Contacts are shared (`contacts.contact:share`): a reader changes nothing but their favourite, a writer every field and the photo.

## The server

It serves contacts as a provider only, the app's web client included, which reaches them through the core's relay. A contact belongs to its owner and records who created it, through which app; `within` a shared contact, a call reaches that contact only.

- **Search** (`contactSearchRank`): every word, without case or accents, names first, then the other fields; three digits or more are also compared with the phones' digits.
- **Trash**: `trash` hides a contact and `restore` brings it back for 24 hours; a job then deletes it (photo and label references included). There is no visible trash. `delete` is immediate.
- **Tools**: `add`, `change`, `favorite`, `remove`, `restore`, each with its undo. Merging and labels are not tools.
- **Labels** are the app's own (`/api/labels`, its session): a name, unique per account, and a colour, holding references to contacts of any provider. A contact no provider answers for is not shown.
- **Import** (`POST /api/imports`): `.vcf` or `.csv`, told apart by content, 10 MB and 5,000 contacts at most, undone as a whole for 24 hours. A photo given by URL is ignored: the server fetches nothing a file asks for.
- **Export**: `.vcf` (3.0) and, in the account's archive, `labels.json`.
- **Preferences** (sort by first or last name, photos in lists) and what the account's phones report of their synchronisation (`/api/phone-syncs/:deviceId`).
- **Settings pages**, drawn by the core: display, import and export, and how Android synchronisation goes (read only: it is turned on and off on the phone).
- **Live updates**: the platform reports changes made through the provider routes; `star` reports its own. The app's topics are `labels` and `preferences`.
- When an account is deleted, its contacts, labels, favourites, preferences and phone reports go, and the references in others' labels to what it owned.

`contracts/` also holds what both sides share: finding and merging duplicates, and reading and writing the files (`./files`).

## The web client

| Address                                     | Shows                                                                                                   |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| `/`                                         | `/favourites`, or `/all` when there is no favourite                                                     |
| `/favourites`                               | their faces, and what is coming with them in the next three weeks: events they are guests of, birthdays |
| `/all?q=&show=&sort=`                       | everyone: by name in letters, by company, or recently added                                             |
| `/labels`, `/labels/:labelId`               | the labels, and one of them                                                                             |
| `/contacts/:providerId/:ownerId/:contactId` | a person                                                                                                |
| `/new?firstName=&email=&phone=`             | New contact, filled in; it never creates by itself                                                      |
| `/duplicates`                               | pairs sharing a number or an address, to merge                                                          |

- **Lists**: the bar searches what is shown, labels included. Rows are chosen (Ctrl or Shift click, `X`, long press) to label, write to, move, delete or export several, and dragged onto the favourites or a label. A provider that didn't answer is named above the list.
- **A person** is corrected where they are read, one line at a time; the whole form is under Edit. What is offered follows the account's access and the provider's operations. With an address, the page lists the events, emails and files in common, each only with its app and permission.
- **Moving** copies a contact to another source, checks the copy, then removes the original; labels and the favourite follow. A photo the target doesn't take is asked about first.
- **Undo** follows deleting, merging, importing, moving and editing.
- **Keys**: `C` new, `J` `K` move, `Enter` open, `X` choose, `E` edit, `S` favourite, `Delete` delete, `Esc` leave the selection.
- **Artemis** is told the place and the contacts shown or open; it may `open_contact` and `show_place`, and changes contacts through the entity's tools.
