import { getSafeCallbackUrl } from '@/lib/account';
import LoginForm from './LoginForm';

export default async function Page({ searchParams }: { searchParams: Promise<{ callbackUrl?: string | string[] }> }) {
  return <LoginForm callbackUrl={getSafeCallbackUrl((await searchParams).callbackUrl)} />;
}
