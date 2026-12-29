'use client';

import { useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useAuth } from '@/lib/AuthContext';
import { SiteHeader } from '@/components/pa/SiteHeader';
import { SiteFooter } from '@/components/pa/SiteFooter';
import { MobileTabBar } from '@/components/pa/MobileTabBar';
import { Spinner } from '@/components/pa/Section';

/** The student area sits inside the normal website: same header and footer, with account tabs under each page's title band. */
export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { isAuthenticated, isLoadingAuth } = useAuth();

  useEffect(() => {
    if (!isLoadingAuth && !isAuthenticated) router.replace(`/sign-in?next=${encodeURIComponent(pathname || '/dashboard')}`);
  }, [isLoadingAuth, isAuthenticated, pathname, router]);

  return (
    <div className="flex min-h-screen flex-col bg-[#FCFCFF]">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-3 focus:z-50 focus:rounded-md focus:bg-white focus:px-3 focus:py-2">
        Skip to content
      </a>
      <SiteHeader />
      <main id="main" className="flex-1">
        {isLoadingAuth || !isAuthenticated ? (
          <div className="grid min-h-[50vh] place-items-center">
            <Spinner />
          </div>
        ) : (
          children
        )}
      </main>
      <SiteFooter />
      <MobileTabBar />
    </div>
  );
}
