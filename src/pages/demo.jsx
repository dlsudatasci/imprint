import Page from '@/ui/page';
import HelpDirectory from '@/features/contribute/help';

/** /demo: the annotation guide, open to anyone. The same as /contribute/help. */
export default function DemoPage() {
    return (
        <Page
            title="Annotation guide - Imprint"
            description="How an Imprint session goes, step by step, with the tool's own buttons and questions."
            contribute={false}
        >
            <HelpDirectory />
        </Page>
    );
}
