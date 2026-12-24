import nodemailer from "nodemailer";

/** What the emails share: the account they are sent from, the site's address and the layout. */

/**
 * How long to wait for a mail server, ms, since someone signing up is waiting too: to
 * reach it, and for each answer. The second is longer, or a mail already accepted could
 * be taken for one that failed.
 */
export const MAIL_TIMEOUTS = Object.freeze({ connectionTimeout: 10_000, greetingTimeout: 10_000, socketTimeout: 30_000 });

/** The connection every email goes out on (EMAIL_SERVICE, EMAIL_USER, EMAIL_PASS). */
export function createMailTransport() {
  return nodemailer.createTransport({
    service: process.env.EMAIL_SERVICE || "gmail",
    auth: { user: process.env.EMAIL_USER, pass: process.env.EMAIL_PASS },
    ...MAIL_TIMEOUTS,
  });
}

/** The From line. */
export function mailFrom(address = process.env.EMAIL_USER || "no-reply@imprint.com") {
  return `"Imprint Support" <${address}>`;
}

/**
 * The site's own address for links in an email. From NEXTAUTH_URL, never the request's
 * Host header, which a stranger could set.
 */
export function siteOrigin(baseUrl = process.env.NEXTAUTH_URL || "http://localhost:3000") {
  return String(baseUrl).replace(/\/+$/, "");
}

/**
 * An email with one button. Every value is HTML already, so the caller escapes user
 * text.
 */
export function linkMailHtml({ heading, greeting, body, button, url, ignore, fallback }) {
  return `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 8px; overflow: hidden;">
          <div style="background-color: #004aad; padding: 20px; text-align: center;">
            <h1 style="color: white; margin: 0;">Imprint</h1>
          </div>
          <div style="padding: 30px; background-color: #ffffff;">
            <h2 style="color: #1e293b; margin-top: 0;">${heading}</h2>
            <p style="color: #475569; line-height: 1.6;">${greeting}</p>
            <p style="color: #475569; line-height: 1.6;">${body}</p>
            <div style="text-align: center; margin: 30px 0;">
              <a href="${url}" style="background-color: #004aad; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; font-weight: bold; display: inline-block;">${button}</a>
            </div>
            <p style="color: #475569; line-height: 1.6;">${ignore}</p>
            <hr style="border: 0; border-top: 1px solid #e2e8f0; margin: 30px 0;" />
            <p style="color: #94a3b8; font-size: 12px; text-align: center;">${fallback}<br/>
            <a href="${url}" style="color: #004aad; word-break: break-all;">${url}</a></p>
          </div>
        </div>
      `;
}
