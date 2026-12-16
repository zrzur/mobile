import { haptics } from "@/ui/kit/haptics";

/**
 * A reaction request that may fail (no permission, rate limit, offline):
 * the SDK's react/unreact/clearReactions do not catch, so a refusal would be
 * an unhandled rejection with nothing shown. A failed one gives the error
 * buzz instead; the reaction bar stays as the server has it.
 */
export function settleReaction(request: Promise<unknown>, onError?: (err: unknown) => void): void {
  request.catch((err: unknown) => {
    haptics.error();
    onError?.(err);
  });
}
