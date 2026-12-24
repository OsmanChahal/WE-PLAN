import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useFeedback } from '../../components/feedback';
import { Button, cx, Field, inputStyle } from '../../components/ui';
import { useJoinRoom, type RoomRow } from '../../data/rooms';
import { cleanCode, clearPendingInvite, pendingInvite, showCode } from '../../lib/invite';

export function JoinForm({ onJoined }: { onJoined: (room: RoomRow) => void }) {
  const { t } = useTranslation();
  const { showError } = useFeedback();
  const join = useJoinRoom();
  const [code, setCode] = useState(() => pendingInvite() ?? '');

  const submit = (event: FormEvent) => {
    event.preventDefault();
    join.mutate(code, {
      onSuccess: (room) => {
        clearPendingInvite();
        onJoined(room);
      },
      onError: showError,
    });
  };

  return (
    <form onSubmit={submit} className="grid gap-4">
      <Field label={t('rooms.code')} hint={t('rooms.codeHint')}>
        {(ids) => (
          <input
            {...ids}
            required
            dir="ltr"
            // Two groups of four, with or without the dash.
            pattern="[A-Z0-9]{4}-?[A-Z0-9]{4}"
            title={t('rooms.codeHint')}
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            placeholder="ABCD-2345"
            value={showCode(code)}
            onChange={(event) => setCode(cleanCode(event.target.value))}
            className={cx(inputStyle, 'text-center font-bold tracking-widest')}
          />
        )}
      </Field>
      <Button type="submit" busy={join.isPending} disabled={code.length < 8}>
        {t('rooms.join')}
      </Button>
    </form>
  );
}
