export type ErrorCode = "unauthenticated" | "forbidden" | "not_found" | "invalid" | "payment_required" | "conflict" | "unavailable" | "internal";

export class AppError extends Error {
  constructor(public code: ErrorCode, message: string) {
    super(message);
  }
}
