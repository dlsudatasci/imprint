import { Button, Container, Display } from "@/ui";
import { ERROR_COPY as COPY } from "./errorCopy";

// eslint-disable-next-line @next/next/no-location-assign-relative-destination -- a full page load on purpose
const goHome = () => window.location.assign("/");

/**
 * What a page that broke shows. Both buttons load a page in full, since the app in the
 * browser may be the broken part.
 */
export default function ErrorScreen() {
  return (
    <Container as="section" width="reading" className="py-24 text-center lg:py-32">
      <Display>{COPY.title}</Display>
      <p className="mx-auto mt-5 max-w-md text-base font-medium leading-relaxed text-body md:text-lg">{COPY.text}</p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Button onClick={() => window.location.reload()}>{COPY.reload}</Button>
        <Button variant="neutral" onClick={goHome}>{COPY.home}</Button>
      </div>
    </Container>
  );
}
