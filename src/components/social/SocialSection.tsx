import { getSettings } from '@/app/admin/configuracion/actions';
import { getSocialLinks } from '@/lib/social';
import SocialLinks from './SocialLinks';

/** "Seguinos" block of the store pages. Hidden while no profile is configured. */
export default async function SocialSection({ className, titleClassName }: { className: string; titleClassName: string }) {
  const links = getSocialLinks(await getSettings());
  if (links.length === 0) return null;
  return (
    <section className={className}>
      <h2 className={titleClassName}>SEGUINOS</h2>
      <SocialLinks links={links} />
    </section>
  );
}
