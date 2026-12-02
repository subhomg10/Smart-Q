import { NavLink } from 'react-router-dom';

const links = [
  { to: '/admin/dashboard', label: 'Overview', end: true },
  { to: '/admin/workstation', label: 'Workstation' },
  { to: '/admin/services', label: 'Services' },
  { to: '/admin/counters', label: 'Counters' },
  { to: '/admin/analytics', label: 'Analytics' },
];

export function OperatorNav() {
  return (
    <nav aria-label="Operator navigation" className="operator-navigation mb-6 flex flex-wrap gap-2 border-b border-slate-200 pb-3">
      {links.map((link) => (
        <NavLink
          key={link.to}
          to={link.to}
          end={link.end}
          className={({ isActive }) => [
            'rounded-md px-3 py-2 text-sm font-medium transition-colors',
            isActive ? 'bg-slate-800 text-white' : 'text-slate-700 hover:bg-slate-100',
          ].join(' ')}
        >
          {link.label}
        </NavLink>
      ))}
    </nav>
  );
}
