import React, { useCallback, useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import { useRouter } from "next/router";

import Page from "@/ui/page";
import { Button, H1, H2, Card, Container } from "@/ui";
import ContentSkeleton from "@/features/layout/contentSkeleton";
import { EXIT_SURVEY_QUESTIONS, QUESTION_KEYS } from "@/util/validators/exitSurvey";
import { takesContributorInstruments } from "@/util/validators/contributorInstruments";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/pages/api/auth/[...nextauth]";
import { connectToDatabase } from "@/util/mongodb";
import { ObjectId } from "mongodb";

const EMPTY_RESPONSES = Object.fromEntries(QUESTION_KEYS.map((key) => [key, ""]));

export default function ExitSurveyPage() {
  const { status } = useSession();
  const router = useRouter();
  const loading = status === "loading";

  const [responses, setResponses] = useState(EMPTY_RESPONSES);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [loadingExisting, setLoadingExisting] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [error, setError] = useState(null);

  const loadExisting = useCallback(async () => {
    setLoadingExisting(true);
    setLoadFailed(false);
    try {
      const res = await fetch("/api/exit-survey");
      if (!res.ok) throw new Error("Failed to load");
      const data = await res.json();
      if (data.survey?.responses) {
        const loaded = { ...EMPTY_RESPONSES };
        for (const key of QUESTION_KEYS) {
          loaded[key] = data.survey.responses[key] || "";
        }
        setResponses(loaded);
      }
    } catch {
      // No form: saving replaces every answer, so a blank one could erase them
      setLoadFailed(true);
    } finally {
      setLoadingExisting(false);
    }
  }, []);

  useEffect(() => {
    if (status === "authenticated") loadExisting();
  }, [status, loadExisting]);

  if (loading || loadingExisting) {
    return (
      <Page title="Exit Survey - Imprint" contribute>
        <ContentSkeleton />
      </Page>
    );
  }

  if (status === "unauthenticated") {
    router.replace("/auth/signin");
    return null;
  }

  if (loadFailed) {
    return (
      <Page title="Exit Survey - Imprint" contribute>
        <Container className="max-w-2xl py-16">
          <div className="text-center">
            <H1 className="mb-4">Exit Questionnaire</H1>
            <p role="alert" className="text-muted text-lg mb-8">
              Your saved answers could not be loaded. Check your connection and try again.
            </p>
            <div className="flex gap-4 justify-center">
              <Button onClick={() => router.push("/contribute")} variant="neutral">
                Back to Dashboard
              </Button>
              <Button onClick={loadExisting}>Try again</Button>
            </div>
          </div>
        </Container>
      </Page>
    );
  }

  const hasContent = QUESTION_KEYS.some((k) => responses[k].trim() !== "");
  const canSubmit = hasContent && !submitting;

  function setField(key, value) {
    setResponses((prev) => ({ ...prev, [key]: value }));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!canSubmit) return;
    setSubmitting(true);
    setError(null);

    try {
      const res = await fetch("/api/exit-survey", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ responses }),
      });

      if (!res.ok) {
        const data = await res.json();
        setError(data.message || "Something went wrong.");
        return;
      }

      setSubmitted(true);
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  if (submitted) {
    return (
      <Page title="Exit Survey - Imprint" contribute>
        <Container className="max-w-2xl py-16">
          <div className="text-center">
            <H1 className="mb-4">Thank you for your feedback!</H1>
            <p className="text-muted text-lg mb-8">
              Your responses have been saved. You can update them anytime by
              revisiting this page.
            </p>
            <div className="flex gap-4 justify-center">
              <Button onClick={() => setSubmitted(false)} variant="neutral">
                Edit Responses
              </Button>
              <Button onClick={() => router.push("/contribute")}>
                Back to Dashboard
              </Button>
            </div>
          </div>
        </Container>
      </Page>
    );
  }

  return (
    <Page title="Exit Survey - Imprint" contribute>
      <Container className="max-w-2xl py-12">
        <div className="mb-8">
          <H1 className="mb-2">Exit Questionnaire</H1>
          <p className="text-muted text-lg">
            Help us understand your experience. All questions are open-ended and
            optional, but please answer at least one. Your honest feedback is
            valuable regardless of how many sessions you completed.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-8">
          <Card padding="lg">
            <H2 className="mb-6">Your Experience</H2>
            <div className="space-y-8">
              {EXIT_SURVEY_QUESTIONS.map((q, i) => (
                <div key={q.key}>
                  <label htmlFor={q.key} className="block text-ink font-medium mb-1">
                    {i + 1}. {q.label}
                  </label>
                  <p id={`${q.key}-prompt`} className="text-muted text-sm mb-3">{q.prompt}</p>
                  <textarea
                    id={q.key}
                    aria-describedby={`${q.key}-prompt`}
                    value={responses[q.key]}
                    onChange={(e) => setField(q.key, e.target.value)}
                    maxLength={2000}
                    rows={4}
                    className="w-full rounded-control border border-line bg-surface px-4 py-3 text-body text-sm placeholder-muted focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary resize-y"
                    placeholder="Optional"
                  />
                </div>
              ))}
            </div>
          </Card>

          {error && (
            <p className="text-sm text-danger font-medium text-center bg-danger-soft p-3 rounded-control border border-danger-border">
              {error}
            </p>
          )}

          <div className="flex gap-4 justify-end">
            <Button
              variant="neutral"
              onClick={() => router.push("/contribute")}
              type="button"
            >
              Back to Dashboard
            </Button>
            <Button type="submit" disabled={!canSubmit}>
              {submitting ? "Saving..." : "Submit Survey"}
            </Button>
          </div>
        </form>
      </Container>
    </Page>
  );
}

// Annotators cannot take the exit survey, so they are sent back to
// /contribute. The role is read from the database, since an admin can change
// it after sign-in. /api/exit-survey refuses them as well.
export async function getServerSideProps(context) {
  const session = await getServerSession(context.req, context.res, authOptions);
  if (session?.user?._id) {
    try {
      const { db } = await connectToDatabase();
      const user = await db
        .collection("users")
        .findOne({ _id: new ObjectId(session.user._id) }, { projection: { role: 1 } });
      if (!takesContributorInstruments(user?.role)) {
        return { redirect: { destination: "/contribute", permanent: false } };
      }
    } catch (error) {
      // Render the page. The API still refuses an annotator.
      console.error("exit-survey getServerSideProps: role lookup failed:", error);
    }
  }
  return { props: { session: session ?? null } };
}
