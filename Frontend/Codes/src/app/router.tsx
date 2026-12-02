/* Route table. BrowserRouter is mounted once in main.tsx; do not create a second router here. */
import { lazy, Suspense } from 'react';
import { Route, Routes } from 'react-router-dom';
import { LayoutRoot } from '@/app/layout';
import BoxLoader from '@/components/ui/box-loader';

const WelcomeLanding = lazy(() => import('@/features/citizen/pages/WelcomeLanding'));
const CitizenLogin = lazy(() => import('@/features/citizen/pages/CitizenLogin'));
const CitizenServices = lazy(() => import('@/features/citizen/pages/CitizenServices'));
const CitizenDepartment = lazy(() => import('@/features/citizen/pages/CitizenDepartment'));
const CitizenServiceDetail = lazy(() => import('@/features/citizen/pages/CitizenServiceDetail'));
const CitizenMyQueues = lazy(() => import('@/features/citizen/pages/CitizenMyQueues'));
const CitizenTicket = lazy(() => import('@/features/citizen/pages/CitizenTicket'));
const OperatorLogin = lazy(() => import('@/features/operator/pages/OperatorLogin'));
const OperatorDashboard = lazy(() => import('@/features/operator/pages/OperatorDashboard'));
const OperatorSelectWorkstation = lazy(() => import('@/features/operator/pages/OperatorSelectWorkstation'));
const OperatorQueue = lazy(() => import('@/features/operator/pages/OperatorQueue'));
const OperatorServices = lazy(() => import('@/features/operator/pages/OperatorServices'));
const OperatorCounters = lazy(() => import('@/features/operator/pages/OperatorCounters'));
const OperatorAnalytics = lazy(() => import('@/features/operator/pages/OperatorAnalytics'));
const PublicDisplay = lazy(() => import('@/features/display/pages/PublicDisplay'));

function LoadingFallback() {
  return <main className="grid min-h-screen place-items-center"><BoxLoader label="Opening SMART-Q" /></main>;
}

export default function Router() {
  return (
    <Suspense fallback={<LoadingFallback />}>
      <Routes>
        <Route element={<LayoutRoot />}>
          <Route path="/" element={<WelcomeLanding />} />
          <Route path="/entry" element={<WelcomeLanding />} />
          <Route path="/citizen/login" element={<CitizenLogin />} />
          <Route path="/citizen/services" element={<CitizenServices />} />
          <Route path="/citizen/departments/:slug" element={<CitizenDepartment />} />
          <Route path="/citizen/services/:slug" element={<CitizenServiceDetail />} />
          <Route path="/citizen/my-queues" element={<CitizenMyQueues />} />
          <Route path="/citizen/tickets/:publicId" element={<CitizenTicket />} />
          <Route path="/admin" element={<OperatorLogin />} />
          <Route path="/admin/login" element={<OperatorLogin />} />
          <Route path="/admin/dashboard" element={<OperatorDashboard />} />
          <Route path="/admin/workstation" element={<OperatorSelectWorkstation />} />
          <Route path="/admin/queues/:serviceId" element={<OperatorQueue />} />
          <Route path="/admin/services" element={<OperatorServices />} />
          <Route path="/admin/counters" element={<OperatorCounters />} />
          <Route path="/admin/analytics" element={<OperatorAnalytics />} />
          <Route path="/operator/login" element={<OperatorLogin />} />
          <Route path="/operator" element={<OperatorDashboard />} />
          <Route path="/operator/select-workstation" element={<OperatorSelectWorkstation />} />
          <Route path="/operator/queues/:serviceId" element={<OperatorQueue />} />
          <Route path="/operator/services" element={<OperatorServices />} />
          <Route path="/operator/counters" element={<OperatorCounters />} />
          <Route path="/operator/analytics" element={<OperatorAnalytics />} />
          <Route path="/display" element={<PublicDisplay />} />
          <Route path="/display/:locationSlug/:serviceSlug" element={<PublicDisplay />} />
          <Route path="*" element={<main className="mx-auto max-w-3xl p-8"><h1 className="text-2xl font-semibold">Page not found</h1><p className="mt-2 text-slate-600">The page may have moved or the QR code may be incorrect.</p><a className="mt-4 inline-block text-slate-800 underline" href="/entry">Return to SMART-Q entry</a></main>} />
        </Route>
      </Routes>
    </Suspense>
  );
}
