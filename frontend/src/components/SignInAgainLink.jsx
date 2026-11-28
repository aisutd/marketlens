import { Link, useLocation } from "react-router-dom";

// For a rejected sign-in (#88): opens the login page, which returns here
// afterwards. `reauth` lets a user Firebase still counts as signed in reach
// the login page; signing in again as the same account keeps the current
// analysis.
export default function SignInAgainLink({ className = "" }) {
  const location = useLocation();

  return (
    <Link
      to="/login"
      state={{ from: location, reauth: true }}
      className={
        "font-semibold text-primary underline " +
        "focus-visible:outline-2 focus-visible:outline-offset-4 " +
        "focus-visible:outline-primary " +
        className
      }
    >
      Sign in again
    </Link>
  );
}
