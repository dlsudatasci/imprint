import { useEffect, useMemo, useState } from "react";
import { useSession } from "next-auth/react";
import { useRouter } from "next/router";

import Navbar from "@/features/navbarMain";
import Footer from "@/features/footerMain";
import ContentSkeleton from "./contentSkeleton";
import { SiteChromeContext } from "./siteChrome";
import { loginPathFor } from "@/util/loginReturn.mjs";

/**
 * Layout for the signed-in pages. It sends anyone without a session to /login.
 *
 * That redirect runs in the browser and can be bypassed, so it is not a security
 * check: every endpoint these pages call checks the session itself.
 */
export default function Layout({ children }) {
  const { data: session, status } = useSession();
  const loading = status === "loading";
  const router = useRouter();
  const [hidden, setHidden] = useState(false);
  const chrome = useMemo(() => ({ hidden, setHidden }), [hidden]);

  useEffect(() => {
    if (!loading && !session) {
      // The exit questionnaire comes back here after signing in
      router.push(loginPathFor(router.pathname));
    }
  }, [session, loading, router]);

  // A <div>, not <main>: _app.jsx already has the page's only <main>, and the
  // annotation tool's dialogs look for it by query.
  //
  // The page keeps its place in the tree with or without the navbar and footer.
  // Otherwise hiding them would rebuild it and lose the tool's unsaved state.
  const shell = (content) => (
    <SiteChromeContext.Provider value={chrome}>
      <div className={hidden ? undefined : "flex flex-col min-h-screen"}>
        {!hidden && <Navbar />}
        <div className={hidden ? undefined : "flex-grow"}>{content}</div>
        {!hidden && <Footer />}
      </div>
    </SiteChromeContext.Provider>
  );

  // The chrome renders either way, so the page doesn't flash in from blank once
  // the session lands. `!session` is a redirect already in flight.
  if (loading) return shell(<ContentSkeleton />);
  if (!session) return shell(null);

  return shell(children);
}
