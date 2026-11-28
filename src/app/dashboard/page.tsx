import { redirect } from 'next/navigation';
import { getAuthContext } from '@/lib/auth/session';

export default async function DashboardRedirectPage() {
  const ctx = await getAuthContext();
  if (!ctx) {
    redirect('/acceso?mode=login');
  }
  redirect(`/dashboard/${ctx.profile.role}`);
}
