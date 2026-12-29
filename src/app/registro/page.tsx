import { getSafeCallbackUrl } from '@/lib/account';
import RegisterForm from './RegisterForm';

export default async function Page({ searchParams }: { searchParams: Promise<{ callbackUrl?: string | string[] }> }) {
  return <RegisterForm callbackUrl={getSafeCallbackUrl((await searchParams).callbackUrl)} />;
}
