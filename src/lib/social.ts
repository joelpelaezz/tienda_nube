/** Social profiles of the store. The links come only from the store settings. */
export const SOCIAL_NETWORKS = [
  { id: 'instagram', key: 'instagramUrl', label: 'Instagram', profile: 'https://www.instagram.com/', hosts: ['instagram.com'] },
  { id: 'facebook', key: 'facebookUrl', label: 'Facebook', profile: 'https://www.facebook.com/', hosts: ['facebook.com', 'fb.com', 'fb.me'] },
  { id: 'tiktok', key: 'tiktokUrl', label: 'TikTok', profile: 'https://www.tiktok.com/@', hosts: ['tiktok.com'] },
  { id: 'youtube', key: 'youtubeUrl', label: 'YouTube', profile: 'https://www.youtube.com/@', hosts: ['youtube.com', 'youtu.be'] },
  { id: 'twitter', key: 'twitterUrl', label: 'X (Twitter)', profile: 'https://x.com/', hosts: ['x.com', 'twitter.com'] },
  { id: 'pinterest', key: 'pinterestUrl', label: 'Pinterest', profile: 'https://www.pinterest.com/', hosts: ['pinterest.com', 'pin.it'] },
] as const;

export type SocialNetwork = (typeof SOCIAL_NETWORKS)[number];
export type SocialNetworkId = SocialNetwork['id'];
export type SocialSettings = Record<SocialNetwork['key'], string>;
export type SocialLink = { id: SocialNetworkId; label: string; url: string };

/** Accepts "@user" or a copied link and returns a clean https link, or what is wrong with it. */
export function normalizeSocialUrl(id: SocialNetworkId, value: string): { url: string; error?: string } {
  const network = SOCIAL_NETWORKS.find((item) => item.id === id)!;
  const text = value.trim();
  if (!text) return { url: '' };
  const isHost = (host: string) => network.hosts.some((allowed) => host === allowed || host.endsWith(`.${allowed}`));

  const invalid = { url: '', error: `Escribí tu usuario de ${network.label} o pegá el enlace a tu perfil.` };
  if (/^@?[\w.-]+$/.test(text) && !isHost(text.toLowerCase())) return { url: network.profile + text.replace(/^@/, '') };

  let parsed: URL;
  try {
    parsed = new URL(/^[a-z][a-z\d+.-]*:/i.test(text) ? text : `https://${text}`);
  } catch {
    return invalid;
  }
  if (!['https:', 'http:'].includes(parsed.protocol)) return invalid;
  if (!isHost(parsed.hostname)) return { url: '', error: `Ese enlace no es de ${network.label}.` };

  const path = parsed.pathname.replace(/\/+$/, '');
  const pageId = parsed.searchParams.get('id');
  const needsId = id === 'facebook' && path === '/profile.php';
  if (!path || (needsId && !pageId)) return { url: '', error: `Al enlace le falta tu usuario de ${network.label}.` };
  // Everything else after "?" is tracking added when the link was copied.
  return { url: `https://${parsed.hostname}${path}${needsId ? `?id=${encodeURIComponent(pageId!)}` : ''}` };
}

/** Networks to show in the store. Empty or invalid profiles are left out. */
export function getSocialLinks(settings: Partial<SocialSettings>): SocialLink[] {
  return SOCIAL_NETWORKS.flatMap(({ id, key, label }) => {
    const { url } = normalizeSocialUrl(id, settings[key] ?? '');
    return url ? [{ id, label, url }] : [];
  });
}
