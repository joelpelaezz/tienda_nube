import { getWithdrawalCode } from '@/lib/withdrawal';

export const MESSAGE_STATUSES = ['new', 'read', 'replied', 'archived'] as const;
export type MessageStatus = (typeof MESSAGE_STATUSES)[number];

export const MESSAGE_STATUS_LABELS: Record<MessageStatus, string> = {
  new: 'Nuevo',
  read: 'Sin responder',
  replied: 'Respondido',
  archived: 'Archivado',
};

export const MESSAGE_STATUS_BADGES: Record<MessageStatus, string> = {
  new: 'admin-badge admin-badge-info',
  read: 'admin-badge admin-badge-warning',
  replied: 'admin-badge admin-badge-success',
  archived: 'admin-badge admin-badge-neutral',
};

export const MESSAGE_FILTERS = [
  { value: 'sin-responder', label: 'Sin responder', statuses: ['new', 'read'] },
  { value: 'respondidos', label: 'Respondidos', statuses: ['replied'] },
  { value: 'archivados', label: 'Archivados', statuses: ['archived'] },
  { value: 'todos', label: 'Todos', statuses: null },
] as const satisfies readonly { value: string; label: string; statuses: readonly MessageStatus[] | null }[];
export type MessageFilter = (typeof MESSAGE_FILTERS)[number]['value'];

export function isMessageStatus(value: unknown): value is MessageStatus {
  return (MESSAGE_STATUSES as readonly unknown[]).includes(value);
}

export function parseMessageFilter(value: string | undefined): MessageFilter {
  return MESSAGE_FILTERS.find((filter) => filter.value === value)?.value ?? 'sin-responder';
}

/** Returns null when the filter means "every message". */
export function getMessageStatusesForFilter(value: MessageFilter): MessageStatus[] | null {
  const statuses = MESSAGE_FILTERS.find((filter) => filter.value === value)?.statuses;
  return statuses ? [...statuses] : null;
}

type MessageDates = { readAt: Date | null; repliedAt: Date | null };

/** Archiving is only a way to tidy up, so it keeps the reply date and the message can go back to where it was. */
export function getMessageStatusChange(current: MessageDates, status: MessageStatus, now: Date): MessageDates & { status: MessageStatus } {
  const keepsReply = status === 'replied' || status === 'archived';
  return {
    status,
    readAt: status === 'new' ? null : current.readAt ?? now,
    repliedAt: keepsReply ? current.repliedAt ?? (status === 'replied' ? now : null) : null,
  };
}

export function getMessageReply({ name, message }: { name: string; message: string }, storeName: string) {
  const quote = message.split(/\r?\n/).map((line) => `> ${line}`).join('\n');
  const code = getWithdrawalCode(message);
  return {
    subject: code ? `Tu solicitud de arrepentimiento ${code}` : `Tu consulta en ${storeName}`,
    body: `Hola ${name.trim().split(/\s+/)[0]}:\n\n\n\n${storeName}\n\nTu mensaje:\n${quote}`,
  };
}
