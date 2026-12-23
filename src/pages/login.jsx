import { useState, useEffect, useCallback } from "react";
import { signIn, useSession } from "next-auth/react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/router";
import { EyeIcon, EyeOffIcon } from "@/ui";
import Image from "next/image";

import Page from "@/ui/page";
import { AuthCard, Button, Input, Checkbox, Container } from "@/ui";
import GoogleMark from "@/features/auth/GoogleMark";
import { AUTH_COPY, RESEARCHER_EMAIL } from "@/features/auth/authCopy";
import { signInRateLimited, TOO_MANY_ATTEMPTS_ERROR } from "@/features/auth/authResponse";
import { afterLoginPath } from "@/util/loginReturn.mjs";
import { useMediaQuery } from "@/hooks/useMediaQuery";

const COPY = AUTH_COPY.login;

// The scene's 3D library is most of this page's code, so it loads on its own,
// after the form. If it can't be loaded, the page works without it.
const InteractiveObstructions = dynamic(
  () => import("@/ui/InteractiveObstructions").catch(() => () => null),
  { ssr: false },
);
// Where the scene's panel shows (its lg: classes)
const SCENE_QUERY = "(min-width: 1024px)";

/**
 * Sign-in with a password or Google. The password form asks for a username, since
 * that is what annotations are credited to.
 */
export default function Login() {
  const [loadingForm, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [loginError, setLoginError] = useState(false);
  // A refusal that is not about the password: the request limit or a sign-in
  // that could not finish
  const [formNotice, setFormNotice] = useState(null);

  // Drives the scene's reactions. The id goes up every time, so the same reaction
  // can repeat, as after two failed logins in a row.
  const [reaction, setReaction] = useState({ id: 0, type: null });
  const fireReaction = useCallback(
    (type) => setReaction((r) => ({ id: r.id + 1, type })),
    [],
  );
  const { data: session, status } = useSession();
  const loading = status === "loading";
  const router = useRouter();
  const showScene = useMediaQuery(SCENE_QUERY) === true;

  // Set by the signIn callback when someone tries Google on an email that
  // already belongs to a password account. We refuse to link the two (an
  // unverified email can't prove ownership), so point them at the right door.
  const providerNotice =
    router.query.error === "UsePassword"
      ? COPY.usePassword
      : null;

  // One wrapping alert for every refusal, since a Badge stays on one line.
  // NextAuth puts TooManyAttempts in the address when the request limit refuses a
  // sign-in.
  const tooMany = router.query.error === TOO_MANY_ATTEMPTS_ERROR ? AUTH_COPY.tooManyAttempts : null;
  const notice = formNotice || tooMany || providerNotice;

  useEffect(() => {
    // Once the address is read, so `next` (loginReturn.mjs) is known
    if (!loading && session && router.isReady !== false) {
      router.push(afterLoginPath(router.query.next));
    }
  }, [session, loading, router]);

  async function onSubmit(e) {
    e.preventDefault();
    setLoading(true);
    setLoginError(false);
    setFormNotice(null);
    const username = e.currentTarget.username.value;
    const password = e.currentTarget.password.value;
    const rememberMe = e.currentTarget.rememberMe.checked;
    let result;
    try {
      result = await signIn("credentials", {
        username,
        password,
        rememberMe,
        redirect: false,
      });
    } catch (err) {
      // signIn reads every answer as JSON and throws on anything else, which
      // would leave the button on "Logging in..." with nothing said
      console.error("Sign-in request failed:", err);
      setFormNotice(COPY.failed);
      setLoading(false);
      return;
    }

    // The request limit: not a wrong password, so no shake
    if (signInRateLimited(result)) {
      setFormNotice(AUTH_COPY.tooManyAttempts);
      setLoading(false);
      return;
    }

    if (result?.error) {
      setLoginError(true);
      fireReaction("shake");
      setLoading(false);
    } else {
      router.push(afterLoginPath(router.query.next));
    }
  }
  return (
    <Page
      title="Log in - Imprint"
      description="Log in to Imprint to keep annotating sidewalks."
      contribute={false}
    >
      {/* On the page shell, not full width, so the panel and the card line up
          with the navbar above. */}
      <Container className="flex flex-col lg:flex-row lg:min-h-[calc(100vh_-_var(--nav-h))]">

        {/* Left side: the 3D scene, not loaded on small screens. The explicit
            height keeps it on screen: the row starts below the navbar, so a
            stretched panel would run past the fold. */}
        <div className="hidden lg:block lg:w-[55%] lg:h-[calc(100vh_-_var(--nav-h))] relative">
          {showScene && <InteractiveObstructions showPassword={showPassword} reaction={reaction} />}
        </div>

        {/* Right side: the form. Vertical padding only, since the shell has the
            side padding. */}
        <div className="w-full lg:w-[45%] pt-8 pb-20 sm:pt-12 lg:pl-12 relative flex flex-col items-center lg:items-end justify-start z-10">

          <AuthCard
            className="relative z-10"
            masthead={
              <Image
                src="/images/logo/imprint.png"
                alt="Imprint"
                width={56}
                height={56}
                className="w-14 h-14 object-contain"
              />
            }
            title={COPY.title}
            subtitle={
              <>
                {COPY.newHere}{" "}
                <Link href="/register" className="font-semibold text-primary hover:underline">
                  {COPY.createAccount}
                </Link>
              </>
            }
            footer={
              <>
                {COPY.trouble}{" "}
                <a
                  href={`mailto:${RESEARCHER_EMAIL}`}
                  className="text-body font-semibold hover:text-primary transition-colors duration-300"
                >
                  {RESEARCHER_EMAIL}
                </a>
              </>
            }
          >
            {notice ? (
              <p
                role="alert"
                className="mb-6 text-sm font-medium p-3 rounded-control border text-center bg-warning-soft text-warning border-warning-border"
              >
                {notice}
              </p>
            ) : null}

            <form onSubmit={onSubmit} className="w-full">
              <div className="space-y-5 mb-6">
                <Input
                  type="text"
                  placeholder={COPY.username}
                  name="username"
                  aria-label={COPY.username}
                  autoComplete="username"
                  autoCapitalize="none"
                  spellCheck={false}
                  required
                  onFocus={() => fireReaction("nod")}
                />
                <Input
                  type={showPassword ? "text" : "password"}
                  placeholder={COPY.password}
                  name="password"
                  aria-label={COPY.password}
                  autoComplete="current-password"
                  required
                  onFocus={() => fireReaction("nod")}
                  error={loginError ? COPY.invalid : null}
                  trailing={
                    // eslint-disable-next-line react/forbid-elements -- affordance inside Input's trailing slot, not a standalone button
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      aria-label={showPassword ? "Hide password" : "Show password"}
                      className="text-subtle hover:text-body transition-colors duration-300 focus:outline-none"
                    >
                      {showPassword ? <EyeOffIcon size={16} /> : <EyeIcon size={16} />}
                    </button>
                  }
                />

                <div className="flex flex-wrap justify-between items-center gap-x-4 gap-y-2">
                  <Checkbox
                    name="rememberMe"
                    label={COPY.remember}
                    labelClassName="text-muted"
                  />
                  <Link href="/forgot-password" className="text-sm font-semibold text-primary whitespace-nowrap hover:underline">
                    {COPY.forgot}
                  </Link>
                </div>
              </div>

              <div className="space-y-4">
                <Button submit fullWidth disabled={loadingForm}>
                  {loadingForm ? COPY.submitting : COPY.submit}
                </Button>

                <Button
                  variant="neutral"
                  fullWidth
                  onClick={() => signIn("google", { callbackUrl: `${window.location.origin}${afterLoginPath(router.query.next)}` })}
                >
                  <GoogleMark />
                  {AUTH_COPY.google}
                </Button>
              </div>
            </form>
          </AuthCard>
        </div>
      </Container>
    </Page>
  );
}

