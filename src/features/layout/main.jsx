/**
 * Layout for the public pages: a sticky navbar, the page and the footer.
 * contribute.jsx is the one for signed-in pages.
 *
 * It sets no <title>: next/head keeps the last one rendered, so a title here
 * would replace the one <Page> sets.
 */
import Navbar from '@/features/navbarMain';
import Footer from '@/features/footerMain';

export const SKIP_LINK_TEXT = "Skip to content";

export default function Layout({ children }) {
  return (
    <div className="flex min-h-screen flex-col">
      <a
        href="#content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-3 focus:z-[60] focus:rounded-control focus:bg-surface focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-ink focus:shadow-2xl focus:outline-none focus:ring-2 focus:ring-primary/40"
      >
        {SKIP_LINK_TEXT}
      </a>
      <Navbar sticky />
      <div id="content" tabIndex={-1} className="flex-grow focus:outline-none">
        {children}
      </div>
      <Footer />
    </div>
  );
}
