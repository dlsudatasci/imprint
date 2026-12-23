/** /contribute/help: the annotation guide, signed in. /demo is the public one. */
import Page from '@/ui/page';
import HelpDirectory from '@/features/contribute/help';

export default function ContributePage() {
  return (
    <Page
      title="Annotation guide - Imprint"
      description="How an Imprint session goes, step by step, with the tool's own buttons and questions."
      contribute
    >
      <HelpDirectory />
    </Page>
  );
}
