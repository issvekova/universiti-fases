export const SUPPORT_URL = "https://t.me/issvekova";
export const TECHNICAL_ERROR =
  "Не удалось выполнить действие. Попробуйте ещё раз. По всем техническим вопросам и проблемам обращайтесь в Telegram: @issvekova.";

/** Only explicitly authored, user-facing messages may reach the interface. */
export class PublicError extends Error {}

export function errorMessage(error: unknown): string {
  return error instanceof PublicError ? error.message : TECHNICAL_ERROR;
}

export function apiError(
  body: { error?: unknown; userFacing?: boolean },
  status: number,
): Error {
  return status < 500 &&
    body.userFacing === true &&
    typeof body.error === "string"
    ? new PublicError(body.error)
    : new Error("Request failed");
}
