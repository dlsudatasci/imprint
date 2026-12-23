import Head from 'next/head';

import MainLayout from '@/features/layout/main';
import ContributeLayout from '@/features/layout/contribute';
import { tokens } from '../tokens';

/** Used when a page gives no description of its own. */
export const DEFAULT_DESCRIPTION =
  "Imprint is a crowdsourcing platform for mapping what gets in the way on Metro Manila's sidewalks.";

/** The page ground, for the browser's own toolbar colour on phones. */
const THEME_COLOR = tokens.color.ground;

/**
 * Page shell: the tab's title, the description and the layout. `contribute` picks the
 * signed-in layout, which sends anyone signed out to /login.
 *
 * The icon's path is absolute, since a relative one is looked up in the page's own
 * folder.
 */
export default function Page({
  children, title, description, contribute,
}) {
  return (
    <>
      <Head>
        <title>{title}</title>
        <meta name="description" content={description || DEFAULT_DESCRIPTION} />
        <meta name="theme-color" content={THEME_COLOR} />
        <link rel="icon" href="/images/logo/browser.jpg" />
      </Head>

      {!contribute ? (
        <MainLayout>{children}</MainLayout>
      ) : (
        <ContributeLayout>{children}</ContributeLayout>
      )}
    </>
  );
}
