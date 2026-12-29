// Asks the Worker whether the saved code still works, and picks up a name changed elsewhere.
import { getMe } from "./api.js";

export async function checkSession({ code, name }, dispatch) {
  try {
    const me = await getMe(code);
    if (me.name) dispatch({ type: "session/name", code, was: name, name: me.name });
  } catch (error) {
    // Anything but a refused code (offline, server, setup…) changes nothing: the app works offline.
    if (error.code === "bad_code") dispatch({ type: "revoke", code });
  }
}
