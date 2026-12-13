// Only the regression bundle imports this module in place of firebase/auth.
export const fixtureAccount = () =>
  new URLSearchParams(location.search).get("role") === "player" ? "mesa-test-player" : "mesa-test-gm";
export const syntheticToken = async () => "mesa-regression-fictional-session:" + fixtureAccount();
export const getAuth = () => ({ currentUser: { uid: fixtureAccount(), getIdToken: syntheticToken } });
