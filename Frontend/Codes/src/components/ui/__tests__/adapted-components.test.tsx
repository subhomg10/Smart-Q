import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { SketchButton } from '@/components/ui/sketch-button';
import BoxLoader from '@/components/ui/box-loader';
import NotchedServiceCard from '@/components/ui/notched-service-card';
import LanyardBadge from '@/components/ui/lanyard-badge';
import CitizenEntry from '@/features/citizen/pages/CitizenEntry';
import { QueueLine } from '@/components/ui/queue-line';

function LocationProbe() {
  const location = useLocation();
  return <output data-testid="current-location">{location.pathname + location.search}</output>;
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('SMART-Q adapted UI components', () => {
  it('shows the SMART-Q welcome heading and routes login with QR context', () => {
    render(
      <MemoryRouter initialEntries={['/entry?location=borough-i&service=property-tax']}>
        <Routes>
          <Route path="/entry" element={<CitizenEntry />} />
          <Route path="/citizen/login" element={<LocationProbe />} />
        </Routes>
      </MemoryRouter>,
    );
    expect(screen.getByRole('heading', { name: 'Welcome to Smart-Q' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /login/i }));
    expect(screen.getByTestId('current-location').textContent).toBe('/citizen/login?location=borough-i&service=property-tax&mode=login');
  });

  it('renders a sketch button and exposes its loading state', () => {
    const onClick = vi.fn();
    render(<SketchButton loading onClick={onClick}>Continue</SketchButton>);
    const button = screen.getByRole('button', { name: /please wait/i });
    expect((button as HTMLButtonElement).disabled).toBe(true);
    expect(button.getAttribute('aria-busy')).toBe('true');
    fireEvent.click(button);
    expect(onClick).not.toHaveBeenCalled();
  });

  it('renders the four-cube loader as an announced status', () => {
    render(<BoxLoader label="Loading SMC departments" />);
    expect(screen.getByRole('status').textContent).toContain('Loading SMC departments');
    expect(document.querySelectorAll('.box-loader .box')).toHaveLength(4);
  });

  it('renders the notched department card as an internal router link', () => {
    render(
      <MemoryRouter>
        <NotchedServiceCard to="/citizen/departments/general" title="General Department" description="Citizen certificates and general enquiries." image="/illustrations/smc-registry.svg" imageAlt="Municipal registry illustration" tags={['Certificates']} />
      </MemoryRouter>,
    );
    const link = screen.getByRole('link', { name: /general department/i });
    expect(link.getAttribute('href')).toBe('/citizen/departments/general');
    expect(screen.getByText(/citizen certificates/i)).toBeTruthy();
  });

  it('renders the SMC lanyard badge with accessible flip control', () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    render(<LanyardBadge title="SMART-Q" subtitle="Siliguri Municipal Corporation" name="SMC OPERATOR" role="QUEUE OPERATIONS" height="300px" />);
    expect(screen.getByRole('button', { name: /badge\. drag to swing/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: /show back/i })).toBeTruthy();
    expect(screen.getByText('SMC OPERATOR')).toBeTruthy();
  });

  it('renders QueueLine with ticket, wait and counter information', () => {
    render(<QueueLine ticketNumber="SMC-024" peopleAhead={4} position={5} estimatedWaitMinutes={12} counterLabel="Counter 03" status="waiting" />);
    expect(screen.getByText('SMC-024')).toBeTruthy();
    expect(screen.getByText('4 people ahead')).toBeTruthy();
    expect(screen.getByText('5')).toBeTruthy();
    expect(screen.getByText('About 12 min')).toBeTruthy();
    expect(screen.getByText('Counter 03')).toBeTruthy();
  });
});
