import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { GoogleSignInButton } from '@/components/GoogleSignInButton';

afterEach(() => { cleanup(); });

describe('GoogleSignInButton prototype placeholder', () => {
  it('shows the Google logo and label without loading Google authentication', () => {
    render(<GoogleSignInButton />);

    const button = screen.getByRole('button', { name: 'Continue with Google' });
    expect(button.getAttribute('data-prototype-only')).toBe('true');
    expect(button.querySelector('svg')).not.toBeNull();
    expect(document.querySelector('script[data-smartq-google-identity]')).toBeNull();
  });

  it('does not attempt to sign in when clicked', () => {
    render(<GoogleSignInButton />);
    fireEvent.click(screen.getByRole('button', { name: 'Continue with Google' }));
    expect(document.querySelector('script[data-smartq-google-identity]')).toBeNull();
  });
});
