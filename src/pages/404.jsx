import Link from "next/link";
import Page from "@/ui/page";
import { Button, Container, Display } from "@/ui";
import { NOT_FOUND_COPY as COPY } from "@/features/notFound/notFoundCopy";

/** Replaces Next.js's bare 404 page, which has no navbar and no way back. */
export default function NotFound() {
  return (
    <Page title="Page not found - Imprint" description={COPY.text} contribute={false}>
      <Container as="section" width="reading" className="py-24 text-center lg:py-32">
        <p className="text-sm font-semibold text-primary tabular-nums">{COPY.code}</p>
        <Display className="mt-3">{COPY.title}</Display>
        <p className="mx-auto mt-5 max-w-md text-base font-medium leading-relaxed text-body md:text-lg">{COPY.text}</p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Link href="/" tabIndex={-1}>
            <Button>{COPY.home}</Button>
          </Link>
          <Link href="/demo" tabIndex={-1}>
            <Button variant="neutral">{COPY.guide}</Button>
          </Link>
        </div>
      </Container>
    </Page>
  );
}
