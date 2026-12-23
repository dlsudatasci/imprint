import { Skeleton, Container } from "@/ui";

/**
 * Placeholder for any signed-in page while it loads, so it has their common
 * shape rather than any one page's.
 */
export default function ContentSkeleton() {
  return (
    <Container className="py-16" aria-busy="true">
      <span className="sr-only">Loading</span>
      <Skeleton className="h-10 w-64 max-w-full mb-4" />
      <Skeleton className="h-5 w-96 max-w-full mb-12" />
      <Skeleton className="h-64 w-full mb-8" />
      <div className="flex flex-col sm:flex-row gap-6">
        <Skeleton className="h-28 flex-1" />
        <Skeleton className="h-28 flex-1" />
        <Skeleton className="h-28 flex-1" />
      </div>
    </Container>
  );
}
