// Only the regression bundle imports this module in place of firebase/auth.
export const syntheticToken = async () => "mesa-regression-fictional-session";
export const getAuth = () => ({ currentUser: { getIdToken: syntheticToken } });
