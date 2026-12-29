const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]!);

/** C4-TRACE: anyone can type any name with somebody else's email, so a name that could carry a link is left out. */
export const getGreeting = (name: string | null) =>
  name && /^[\p{L}\p{M}' -]{1,40}$/u.test(name.trim()) ? `Hola ${name.trim()}:` : 'Hola:';

/** The text and HTML versions of an email, from the same content. */
export function renderEmail({ greeting, intro, lines = [], button, outro }: {
  greeting: string; intro: string; lines?: string[]; button: { label: string; href: string }; outro?: string;
}): { text: string; html: string } {
  const text = [greeting, intro, lines.join('\n'), `${button.label}:\n${button.href}`, outro].filter(Boolean).join('\n\n');
  const paragraph = (value: string) => `<p>${escapeHtml(value)}</p>`;
  const html = `<div style="max-width:480px;margin:0 auto;font-family:Arial,sans-serif;font-size:15px;line-height:1.6;color:#393D36">
${paragraph(greeting)}${paragraph(intro)}
${lines.length ? `<p style="padding:12px 16px;border:1px solid #e5e5e5">${lines.map(escapeHtml).join('<br>')}</p>` : ''}
<p><a href="${escapeHtml(button.href)}" style="display:inline-block;padding:12px 24px;background:#02285B;color:#ffffff;text-decoration:none;font-weight:bold">${escapeHtml(button.label)}</a></p>
${outro ? paragraph(outro) : ''}</div>`;
  return { text, html };
}
