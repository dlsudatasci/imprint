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
 * Sign-in page, offering both a password account and Google.
 *
 * The two identify people differently: password login asks for a username,
 * while Google works from an email address. Username is what annotations are
 * credited to, so that is what contributors are asked to remember.
 *
 * The animated scene alongside the form shows boxes being drawn around
 * obstructions, so a visitor can see what contributing involves before signing
 * up.
 *
 * Wording from authCopy.js, the Google mark drawn inline rather than loaded
 * from another site, autocomplete on both fields so password managers fill
 * them, and a row under the fields that wraps instead of breaking "Forgot
 * password?" over two lines on a phone.
 */
export default function Login() {
  const [loadingForm, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [loginError, setLoginError] = useState(false);
  // A refusal that is not about the password: the request limit or a sign-in
  // that could not finish
  const [formNotice, setFormNotice] = useState(null);

  /*
   * Drives the scene's reactions. The id increments on every fire so the same
   * reaction can repeat — two failed logins in a row, or tabbing between the
   * fields — where comparing the type alone would swallow the second one.
   */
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

  // The request limit, a sign-in that could not finish, or the Google refusal above,
  // shown as one wrapping alert (a Badge stays on one line, so the Google sentence
  // would run past the card on a phone). TooManyAttempts in the address is where
  // NextAuth sends a sign-in the limit refused while redirecting (the url in
  // deploy/coolify/nginx.conf's 429), as after creating an account.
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
      // used to leave the button on "Logging in..." with nothing said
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
      {/* On the page shell, not full-bleed: that is what puts the 3D panel's
          left edge under the logo and the auth card's right edge under the nav
          links. Bleeding to the viewport edge put this page on its own grid,
          so nothing here lined up with the navbar above it. */}
      <Container className="flex flex-col lg:flex-row lg:min-h-[calc(100vh_-_var(--nav-h))]">

        {/* Left Side: Interactive 3D Canvas (not loaded on small screens).
            55/45 rather than the 58/50 this used to be — those totalled 108%,
            so flex silently shrank both and the panel never got the width it
            asked for. 55/45 is what was actually rendering, minus the overflow.

            The explicit height is what keeps the scene on screen. The row is
            min-h-screen, but it starts *below* the navbar, so a stretched panel
            ran 100vh + navbar tall and its bottom fell past the fold on short
            viewports. --nav-h is declared in globals.scss next to a note about
            where it comes from. */}
        <div className="hidden lg:block lg:w-[55%] lg:h-[calc(100vh_-_var(--nav-h))] relative">
          {showScene && <InteractiveObstructions showPassword={showPassword} reaction={reaction} />}
        </div>

        {/* Right Side: Auth Form */}
        {/* Vertical padding only: the shell owns the side gutter now, and adding
            the column's own on top of it squeezed the card by 40px on a phone.
            lg:pl-12 is the gap from the 3D panel. Right-aligned at lg so the
            card's edge is the shell's edge — the line the nav links end on —
            and centred below lg, where the panel is hidden and there is nothing
            to align to. */}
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

