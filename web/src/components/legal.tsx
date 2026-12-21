import { CONTACT_EMAIL, OPERATOR, SITE_NAME, TELEGRAM_URL, X_URL } from "@/lib/config";

/** Date the Terms and Privacy text last changed. Update it whenever either page changes. */
export const LEGAL_UPDATED = "21 December 2026";

/** "we": the named operator if one is set, otherwise a plain description. */
export const WE = OPERATOR ? OPERATOR : `the people who run ${SITE_NAME}`;

export function Contact() {
  if (CONTACT_EMAIL) return <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>;
  if (X_URL)
    return (
      <a href={X_URL} target="_blank" rel="noreferrer">
        our X account
      </a>
    );
  if (TELEGRAM_URL)
    return (
      <a href={TELEGRAM_URL} target="_blank" rel="noreferrer">
        our Telegram
      </a>
    );
  return <>the contact details we publish on this site</>;
}
