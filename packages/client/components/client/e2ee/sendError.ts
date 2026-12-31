/** Error types the app shows (components/i18n/errors.tsx) */
const TYPES = {
  // files cannot be encrypted yet (phase 3): said as a refused file
  files: "FileTypeNotAllowed",
  locked: "E2eeRequired",
  not_ready: "E2eeRequired",
  // a poll, sticker, invite to play, forward or scheduled message
  text_only: "E2eeTextOnly",
  // written before the chat was encrypted: it can only stay or be deleted
  old_message: "CannotEditMessage",
} as const;

/** A message that this device cannot send encrypted */
export class E2eeSendError extends Error {
  /** As an API error's type, so the outbox and the error texts know it */
  readonly type: string;
  constructor(readonly reason: keyof typeof TYPES) {
    super(`e2ee: ${reason}`);
    this.type = TYPES[reason];
  }
}
