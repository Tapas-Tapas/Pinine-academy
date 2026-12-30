import Link from 'next/link';
import { SiteHeader } from '@/components/pa/SiteHeader';
import { SiteFooter } from '@/components/pa/SiteFooter';
import { MobileTabBar } from '@/components/pa/MobileTabBar';
import { PageBand, H5_WRAP } from '@/components/pa/h5';

export const metadata = { title: 'Page not found' };

/** Any unknown address, and any notFound() in a page: the site frame, a plain message and the main ways on. */
export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col bg-white">
      <SiteHeader />
      <main id="main" className="flex-1">
        <PageBand title="We can't find this page" intro="The link may be old, or the address may have a typo." />
        <div className={`${H5_WRAP} flex flex-wrap gap-3 py-8 font-tight md:py-12`}>
          <Link href="/" className="h5-btn h5-btn-green">Go to the home page</Link>
          <Link href="/books" className="h5-btn h5-btn-line">See books</Link>
          <Link href="/examinations" className="h5-btn h5-btn-line">See mock tests</Link>
          <Link href="/contact" className="h5-btn h5-btn-line">Contact us</Link>
        </div>
      </main>
      <SiteFooter />
      <MobileTabBar />
    </div>
  );
}
