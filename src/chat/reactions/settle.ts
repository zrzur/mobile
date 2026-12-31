import { showError } from "@/ui/kit/toast";

/**
 * A reaction request that may fail (no permission, rate limit, offline):
 * the SDK's react/unreact/clearReactions do not catch, so a refusal would be
 * an unhandled rejection with nothing shown. A failed one says why in the
 * app's toast (with its error buzz); the reaction bar stays as the server
 * has it.
 */
export function settleReaction(request: Promise<unknown>): void {
  request.catch(showError);
}
