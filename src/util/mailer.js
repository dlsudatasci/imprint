import nodemailer from "nodemailer";

/** What the emails share: the account they are sent from, the site's address and the layout. */

/** The connection every email goes out on (EMAIL_SERVICE, EMAIL_USER, EMAIL_PASS). */
export function createMailTransport() {
  return nodemailer.createTransport({
    service: process.env.EMAIL_SERVICE || "gmail",
    auth: { user: process.env.EMAIL_USER, pass: process.env.EMAIL_PASS },
  });
}

/** The From line. */
export function mailFrom(address = process.env.EMAIL_USER || "no-reply@imprint.com") {
  return `"Imprint Support" <${address}>`;
}

/**
 * The site's own address for links in an email, with no slash at the end. It
 * comes from NEXTAUTH_URL and never from the request's Host header, which a
 * stranger could set to send someone a link to another site.
 */
export function siteOrigin(baseUrl = process.env.NEXTAUTH_URL || "http://localhost:3000") {
  return String(baseUrl).replace(/\/+$/, "");
}

/**
 * The page of an email with one button: a heading, a greeting, a sentence, the
 * button, a closing line, and the link again as text. Every value is HTML
 * already, so the caller escapes what came from a person.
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
