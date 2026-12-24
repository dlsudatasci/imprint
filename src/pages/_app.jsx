import { Plus_Jakarta_Sans, Ysabeau } from 'next/font/google';
import './_app/globals.scss';
import "@/ui/annotation-tool/Toolstyles.css";
import { SessionProvider } from 'next-auth/react';
import Head from 'next/head';
import ErrorBoundary from '@/features/error/ErrorBoundary';

// Body and UI face. Variable weight 200-800.
const jakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  variable: '--font-jakarta',
  display: 'swap',
});

// Display face, headings only. Loaded at the weights the type scale uses
// rather than the full 1-1000 axis, to keep the payload down.
const ysabeau = Ysabeau({
  subsets: ['latin'],
  variable: '--font-ysabeau',
  display: 'swap',
  weight: ['500', '600', '700', '800'],
});

/**
 * Root wrapper for every page. Passing `session` on lets a page that loads it on
 * the server render signed in from the first paint. The <main> here is the only
 * one, and dialogs find it by query to render into.
 */
export default function App({ Component, router, pageProps: { session, ...pageProps } }) {
  return (
    <SessionProvider session={session}>
      {/* One viewport tag for every page. viewport-fit=cover lets the
          annotation screen reach under a phone's notch and home indicator,
          which it pads with the safe-area insets. Page zoom stays allowed. */}
      <Head>
        <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" key="viewport" />
      </Head>
      <main className={`${jakarta.variable} ${ysabeau.variable} font-sans min-h-screen flex flex-col`}>
        {/* A new page starts afresh, so one that broke does not hide the next */}
        <ErrorBoundary key={router.pathname}>
          <Component {...pageProps} />
        </ErrorBoundary>
      </main>
    </SessionProvider>
  );
}