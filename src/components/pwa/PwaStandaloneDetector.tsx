'use client';

import { useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';

interface NavigatorWithStandalone extends Navigator {
  standalone?: boolean;
}

export function PwaStandaloneDetector() {
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    if (pathname !== '/') return;

    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as NavigatorWithStandalone).standalone === true;

    if (isStandalone) {
      router.replace('/app');
    }
  }, [pathname, router]);

  return null;
}
