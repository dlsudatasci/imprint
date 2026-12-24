import Page from "@/ui/page";
import ErrorScreen from "@/features/error/ErrorScreen";
import { ERROR_COPY as COPY } from "@/features/error/errorCopy";

/** Replaces Next.js's bare 500 page, for a page the server could not make. */
export default function ServerError() {
  return (
    <Page title="Something went wrong - Imprint" description={COPY.text} contribute={false}>
      <ErrorScreen />
    </Page>
  );
}
