import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { completeGoogleRedirect } from '../lib/firebase';
import { api } from '../lib/api';
import { Spinner } from '../components/design';

/** Firebase redirects the embedded WebView here after Google sign-in. */
export function GoogleReturnScreen() {
  const [message, setMessage] = useState('Finishing Google sign-in…');
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const identity = await completeGoogleRedirect();
        if (!identity) {
          if (!cancelled) {
            setMessage('Google did not return a sign-in result.');
            setFailed(true);
          }
          return;
        }
        await api.post('/api/auth/google', { idToken: identity.idToken });
        // Full navigation reloads the session cookie inside the WebView.
        window.location.replace('/');
      } catch {
        if (!cancelled) {
          setMessage('Google sign-in could not be completed. Please try again.');
          setFailed(true);
        }
      }
    })();
    return () => { cancelled = true; };
  }, []);

  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-bone px-6 text-center">
      {!failed ? <Spinner /> : null}
      <p className="text-sm text-ink">{message}</p>
      {failed ? (
        <Link to="/auth/login" className="min-h-11 rounded-field border border-rule bg-paper px-4 py-2 text-sm font-semibold text-indigo">
          Back to sign in
        </Link>
      ) : null}
    </div>
  );
}
