interface GoogleSignInButtonProps {
  disabled?: boolean;
}

/**
 * A visual-only Google sign-in button for the SMART-Q prototype presentation.
 * It intentionally has no click handler and does not load Google's SDK.
 * Citizen access during the demo uses the separate visitor flow.
 */
export function GoogleSignInButton({ disabled = false }: GoogleSignInButtonProps) {
  return (
    <button
      type="button"
      className="citizen-google-signin"
      aria-describedby="google-signin-prototype-note"
      title="Prototype preview — Google sign-in is not connected"
      data-prototype-only="true"
      disabled={disabled}
    >
      <svg className="citizen-google-signin__logo" viewBox="0 0 48 48" aria-hidden="true">
        <path
          fill="#4285F4"
          d="M43.6 24.5c0-1.4-.1-2.7-.4-4H24v7.6h11c-.5 2.4-1.8 4.5-3.9 5.8v4.8h6.3c3.7-3.4 5.8-8.4 5.8-14.2z"
        />
        <path
          fill="#34A853"
          d="M24 44c5.3 0 9.8-1.8 13.1-4.9l-6.3-4.8c-1.8 1.2-4 1.9-6.8 1.9-5.2 0-9.6-3.5-11.2-8.2H6.3v5.1C9.6 39.5 16.3 44 24 44z"
        />
        <path
          fill="#FBBC05"
          d="M12.8 28c-.4-1.2-.7-2.6-.7-4s.2-2.8.7-4v-5.1H6.3C5 17.4 4.2 20.6 4.2 24s.8 6.6 2.1 9.1l6.5-5.1z"
        />
        <path
          fill="#EA4335"
          d="M24 11.8c2.9 0 5.4 1 7.4 2.9l5.6-5.6C33.8 5.8 29.3 4 24 4 16.3 4 9.6 8.5 6.3 14.9l6.5 5.1c1.6-4.7 6-8.2 11.2-8.2z"
        />
      </svg>
      <span>Continue with Google</span>
    </button>
  );
}
