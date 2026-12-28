import { useUndoable } from '@ismou-workspace/app-react';
import { MAX_IMPORT_BYTES } from '@ismou-workspace/contacts-contracts/api';
import { ImportTracker, useFilePicker } from '@ismou-workspace/ui';
import { kindOf } from '@ismou-workspace/ui/brand/kind-icons';
import { type ReactNode, useState } from 'react';
import { useNavigate } from 'react-router';
import { importFile, undoImport } from '../../api/imports.api';
import { CONTACT_WEB_PARAMS, CONTACT_WEB_PATHS } from '../../app.paths';
import { useMessages } from '../../translations';
import { useContactOperations, useFailure } from '../contacts/use-contact-operations';

/** Picking a `.vcf` or `.csv`, its pill while it is read, then what came of it. */
export function useImport(): { pick: () => void; input: ReactNode; pill: ReactNode } {
  const t = useMessages();
  const navigate = useNavigate();
  const operations = useContactOperations();
  const { done } = useUndoable();
  const fail = useFailure();
  const [file, setFile] = useState<File>();

  async function send(chosen: File) {
    if (chosen.size > MAX_IMPORT_BYTES) return done({ message: t.imports.tooLarge });
    setFile(chosen);
    try {
      const { id, imported, skipped } = await importFile(chosen);
      await operations.refresh();
      if (id === null) {
        done({ message: t.imports.none(chosen.name) });
      } else {
        navigate(`${CONTACT_WEB_PATHS.all}?${CONTACT_WEB_PARAMS.sort}=recent`);
        done({
          message: skipped > 0 ? t.imports.partly(imported, skipped) : t.imports.done(imported),
          undo: async () => {
            await undoImport(id);
            await operations.refresh();
          },
        });
      }
    } catch (error) {
      fail(error);
    }
    setFile(undefined);
  }

  const picker = useFilePicker({
    accept: '.vcf,.csv,text/vcard,text/csv',
    multiple: false,
    onPick: ([picked]) => {
      if (picked) void send(picked.file);
    },
  });
  const pill = file && (
    <ImportTracker
      files={[
        {
          id: file.name,
          name: file.name,
          kind: kindOf(file.type, file.name),
          progress: 40,
          detail: t.imports.importing,
        },
      ]}
    />
  );
  return { pick: picker.open, input: picker.input, pill };
}
