/* Citizen routes share the soft-light topography. Admin and public-display
   routes use a quiet neutral canvas so operational text stays easy to read. */

import { Outlet, useLocation } from 'react-router-dom';
import { TopographyBackground } from '@/components/ui/topography-background';
import { SitePreferences } from '@/components/ui/site-preferences';

export function LayoutRoot() {
  const { pathname } = useLocation();
  const isPlainRoute = /^\/(admin|operator|display)(\/|$)/.test(pathname);
  const isDisplayRoute = pathname.startsWith('/display');
  const isWelcomeRoute = pathname === '/' || pathname === '/entry';

  if (isPlainRoute) {
    return (
      <div className={isDisplayRoute ? 'smartq-neutral-shell smartq-neutral-shell--display' : 'smartq-neutral-shell smartq-neutral-shell--admin'}>
        {!isDisplayRoute && <div className="smartq-preferences-bar"><SitePreferences /></div>}
        <div className={`smartq-layout-content${!isDisplayRoute ? ' smartq-layout-content--with-preferences' : ''}`}>
          <Outlet />
        </div>
      </div>
    );
  }

  return (
    <TopographyBackground
      lineColor="#798071"
      levels={20}
      speed={0.18}
      scale={1.3}
      peak={0.15}
      interactive={false}
      className={`smartq-global-topography${!isWelcomeRoute ? ' smartq-global-topography--portal' : ''}`}
    >
      {!isWelcomeRoute && <div className="smartq-preferences-bar"><SitePreferences /></div>}
      <div className={`smartq-layout-content${!isWelcomeRoute ? ' smartq-layout-content--with-preferences' : ''}`}>
        <Outlet />
      </div>
    </TopographyBackground>
  );
}
