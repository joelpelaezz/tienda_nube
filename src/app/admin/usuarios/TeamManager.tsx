'use client';

import { type FormEvent, useEffect, useRef, useState, useTransition } from 'react';
import { ROLES, STAFF_ROLES, isStaffRole, type StaffRole } from '@/lib/permissions';
import { formatDate } from '@/lib/utils/format';
import { changeMemberRole, inviteMember, removeMember, resendInvitation, type TeamResult } from './actions';

export type TeamMember = {
  id: number;
  name: string | null;
  email: string;
  role: StaffRole;
  createdAt: Date | null;
  isSelf: boolean;
  status: 'active' | 'invited' | 'expired';
};

const STATUS = {
  active: { label: 'Activo', badge: 'admin-badge-success' },
  invited: { label: 'Invitación enviada', badge: 'admin-badge-warning' },
  expired: { label: 'Invitación vencida', badge: 'admin-badge-danger' },
};

const EMPTY = { name: '', email: '', role: 'moderator' as StaffRole };

export default function TeamManager({ members }: { members: TeamMember[] }) {
  const [form, setForm] = useState(EMPTY);
  const [result, setResult] = useState<TeamResult | null>(null);
  const [copied, setCopied] = useState(false);
  const [isPending, startTransition] = useTransition();
  const messages = useRef<HTMLDivElement>(null);

  // The form is below the list, so the answer could be out of sight.
  useEffect(() => {
    if (result) messages.current?.scrollIntoView({ block: 'center' });
  }, [result]);

  const run = (action: () => Promise<TeamResult>, onSuccess?: () => void) => {
    setResult(null);
    setCopied(false);
    startTransition(async () => {
      const next = await action().catch((): TeamResult => ({ ok: false, error: 'No pudimos guardar el cambio. Recargá la página y probá de nuevo.' }));
      setResult(next);
      if (next.ok) onSuccess?.();
    });
  };

  const handleInvite = (event: FormEvent) => {
    event.preventDefault();
    if (form.role === 'admin' && !window.confirm(`${form.name || 'Esta persona'} va a poder ver los ingresos, cambiar la configuración y quitarles el acceso a otros. ¿La sumás como administrador?`)) return;
    run(() => inviteMember(form), () => setForm(EMPTY));
  };

  const handleRole = (member: TeamMember, value: string) => {
    if (!isStaffRole(value)) return;
    const name = member.name || member.email;
    if (!window.confirm(`${name} pasa a ser ${ROLES[value].label}. ${ROLES[value].description} ¿Confirmás?`)) return;
    run(() => changeMemberRole(member.id, value));
  };

  const handleRemove = (member: TeamMember) => {
    if (!window.confirm(`${member.name || member.email} deja de entrar a la administración ahora mismo. Conserva su cuenta de cliente. ¿Confirmás?`)) return;
    run(() => removeMember(member.id));
  };

  const link = result?.ok ? result.link : undefined;

  return (
    <>
      <div ref={messages}>
      <div role="status">
        {result?.ok && (
          <div className="admin-card team-result">
            <p>{result.message}</p>
            {link && (
              <div className="team-link">
                <input className="admin-input" readOnly value={link} aria-label="Enlace de la invitación" onFocus={(event) => event.target.select()} />
                <button type="button" className="admin-btn admin-btn-secondary" onClick={() => navigator.clipboard.writeText(link).then(() => setCopied(true), () => setCopied(false))}>
                  {copied ? 'Copiado' : 'Copiar'}
                </button>
              </div>
            )}
          </div>
        )}
      </div>
      {result && !result.ok && <p className="admin-alert-error" role="alert">{result.error}</p>}
      </div>

      <div className="admin-table-container admin-mobile-cards admin-mobile-cards--team">
        <table className="admin-table">
          <thead><tr><th>Persona</th><th>Rol</th><th>Estado</th><th>Desde</th><th>Acciones</th></tr></thead>
          <tbody>
            {members.map((member) => {
              const name = member.name || member.email;
              return (
                <tr key={member.id}>
                  <td>
                    <strong>{name}</strong>{member.isSelf && <span className="admin-td-muted"> (vos)</span>}
                    {member.name && <div className="admin-td-muted">{member.email}</div>}
                  </td>
                  <td>
                    {member.isSelf ? ROLES[member.role].label : (
                      <select className="admin-select" aria-label={`Rol de ${name}`} value={member.role} disabled={isPending} onChange={(event) => handleRole(member, event.target.value)}>
                        {STAFF_ROLES.map((role) => <option key={role} value={role}>{ROLES[role].label}</option>)}
                      </select>
                    )}
                  </td>
                  <td><span className={`admin-badge ${STATUS[member.status].badge}`}>{STATUS[member.status].label}</span></td>
                  <td className="admin-td-muted">{formatDate(member.createdAt)}</td>
                  <td>
                    {member.isSelf ? <span className="admin-td-muted">—</span> : (
                      <div className="team-actions">
                        {member.status !== 'active' && (
                          <button type="button" className="admin-btn admin-btn-secondary admin-btn-sm" disabled={isPending} onClick={() => run(() => resendInvitation(member.id))} aria-label={`Reenviar la invitación a ${name}`}>Reenviar invitación</button>
                        )}
                        <button type="button" className="admin-btn admin-btn-ghost admin-btn-sm admin-btn-danger-text" disabled={isPending} onClick={() => handleRemove(member)} aria-label={`Quitar el acceso a ${name}`}>Quitar acceso</button>
                      </div>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <form className="admin-card team-form" onSubmit={handleInvite}>
        <div className="admin-card-header"><h2 className="admin-card-title">Sumar a alguien</h2></div>
        <div className="admin-card-body">
          <p className="admin-field-help">Recibe un email para elegir su propia contraseña. Si ya tiene cuenta de cliente en la tienda, conserva sus pedidos y elige una contraseña nueva.</p>
          <div className="team-fields">
            <div>
              <label className="admin-form-label" htmlFor="team-name">Nombre</label>
              <input id="team-name" className="admin-input" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} maxLength={120} required autoComplete="off" />
            </div>
            <div>
              <label className="admin-form-label" htmlFor="team-email">Email</label>
              <input id="team-email" type="email" className="admin-input" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} maxLength={180} required autoComplete="off" />
            </div>
          </div>
          <fieldset className="team-roles">
            <legend className="admin-form-label">Rol</legend>
            {STAFF_ROLES.map((role) => (
              <label key={role} className="team-role">
                <input type="radio" name="team-role" value={role} checked={form.role === role} onChange={() => setForm({ ...form, role })} />
                <span><strong>{ROLES[role].label}</strong><span className="team-role-description">{ROLES[role].description}</span></span>
              </label>
            ))}
          </fieldset>
          <button type="submit" className="admin-btn admin-btn-primary" disabled={isPending}>{isPending ? 'Guardando…' : 'Enviar invitación'}</button>
        </div>
      </form>
    </>
  );
}
