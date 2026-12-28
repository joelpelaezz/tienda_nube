'use client';

import { useEffect, useState, useTransition } from 'react';
import { refreshAdminActivity } from '@/components/admin/use-admin-activity';
import type { MessageStatus } from '@/lib/messages';
import { markMessageRead, updateMessageStatus } from './actions';

export default function MessageActions({ id, status, wasReplied, mailLink, whatsAppLink }: {
  id: number;
  status: MessageStatus;
  wasReplied: boolean;
  mailLink: string;
  whatsAppLink: string | null;
}) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState('');
  const [replying, setReplying] = useState(false);

  // Done here and not while rendering, because the browser may load the page in advance.
  useEffect(() => {
    if (status === 'new') markMessageRead(id).then(refreshAdminActivity).catch(() => undefined);
  }, [id, status]);

  const change = (next: MessageStatus) => startTransition(async () => {
    setError('');
    try {
      const result = await updateMessageStatus(id, next);
      if (!result.ok) return setError(result.error);
      setReplying(false);
      refreshAdminActivity();
    } catch {
      setError('No pudimos guardar el cambio. Probá de nuevo.');
    }
  });

  const answered = status === 'replied';
  const archived = status === 'archived';

  return (
    <div className="admin-message-actions">
      <div className="admin-message-buttons">
        <a href={mailLink} className="admin-btn admin-btn-primary" onClick={() => setReplying(true)}>Responder por email</a>
        {whatsAppLink && (
          <a href={whatsAppLink} target="_blank" rel="noopener noreferrer" className="admin-btn admin-btn-secondary" onClick={() => setReplying(true)}>
            Responder por WhatsApp
          </a>
        )}
        {!answered && !archived && (
          <button type="button" className="admin-btn admin-btn-secondary" disabled={pending} onClick={() => change('replied')}>Marcar como respondido</button>
        )}
        {answered && (
          <button type="button" className="admin-btn admin-btn-ghost" disabled={pending} onClick={() => change('read')}>Marcar sin responder</button>
        )}
        {archived ? (
          <button type="button" className="admin-btn admin-btn-secondary" disabled={pending} onClick={() => change(wasReplied ? 'replied' : 'read')}>Desarchivar</button>
        ) : (
          <button type="button" className="admin-btn admin-btn-ghost" disabled={pending} onClick={() => change('archived')}>Archivar</button>
        )}
      </div>
      {replying && !answered && !archived && (
        <p className="admin-hint" role="status">Cuando la envíes, tocá “Marcar como respondido” para sacarla de tus pendientes.</p>
      )}
      {error && <p className="admin-field-error" role="alert">{error}</p>}
    </div>
  );
}
