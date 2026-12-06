/** Throw-away mailbox providers. Signing up with one is refused: such addresses are used for spam accounts. */
const DOMAINS = new Set([
  'mailinator.com', 'guerrillamail.com', 'guerrillamail.net', 'guerrillamail.org', 'sharklasers.com', 'grr.la', '10minutemail.com', '10minutemail.net',
  'tempmail.com', 'temp-mail.org', 'temp-mail.io', 'tempmailo.com', 'yopmail.com', 'yopmail.net', 'trashmail.com', 'trashmail.net', 'throwawaymail.com',
  'getnada.com', 'nada.email', 'maildrop.cc', 'dispostable.com', 'fakeinbox.com', 'mailnesia.com', 'mintemail.com', 'mohmal.com', 'emailondeck.com',
  'spamgourmet.com', 'moakt.com', 'tmpmail.org', 'tmpmail.net', 'burnermail.io', 'discard.email', 'mytemp.email', 'tempinbox.com', 'minuteinbox.com',
]);

export const isDisposableEmail = (email: string) => {
  const domain = email.split('@').pop()?.toLowerCase() ?? '';
  return DOMAINS.has(domain) || [...DOMAINS].some((d) => domain.endsWith(`.${d}`));
};
