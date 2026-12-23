import { clearAllApiKeys } from "../ai/keyStore";
import { notifyError } from "../editor/Main/notifyError";

/**
 * Ends the session, then removes the AI provider keys saved in this browser: they belong to this
 * user, not to whoever signs in next. `logout` is the mutation of useLogout().
 */
export const signOut = (logout: () => Promise<unknown>) =>
  logout().then(clearAllApiKeys).catch(notifyError("Could not sign out"));
