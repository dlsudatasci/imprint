import Link from "next/link";
import { useSession } from "next-auth/react";
import { Button, Container, H2, P } from "@/ui";
import { CLOSING_COPY as COPY } from "./closingCopy";

/**
 * The join card at the end of the landing page. No button shows while the session
 * loads, so a signed-in visitor never sees the sign-up one.
 */
export default function ClosingSection() {
  const { status } = useSession();
  const cta = status === "authenticated" ? COPY.ctaSignedIn : status === "unauthenticated" ? COPY.ctaSignedOut : null;

  return (
    <Container as="section" aria-labelledby="join-title" className="pt-16 pb-20 lg:pt-24 lg:pb-28">
      <div className="flex flex-col gap-8 rounded-modal border border-line bg-surface px-6 py-10 sm:px-10 lg:flex-row lg:items-center lg:justify-between lg:gap-12 lg:px-14 lg:py-12">
        <div className="max-w-xl">
          <H2 className="tracking-tight lg:text-4xl">
            <span id="join-title">{COPY.joinTitle}</span>
          </H2>
          <P className="mt-3">{COPY.joinText}</P>
        </div>
        <div className="min-h-[3.25rem] shrink-0">
          {cta && (
            <Link href="/contribute">
              <Button>{cta}</Button>
            </Link>
          )}
        </div>
      </div>
    </Container>
  );
}
