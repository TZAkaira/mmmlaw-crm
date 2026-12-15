import { RouteObject } from 'react-router';
import { ClientLayout } from '../layouts/ClientLayout';
import { ClientDashboard } from '../../views/common/client-portal/ClientDashboard';
import { MyCases } from '../../views/common/client-portal/MyCases';
import { PortalCaseDetail } from '../../views/common/client-portal/CaseDetail';
import { ClientInvoices } from '../../views/common/client-portal/ClientInvoices';
import { PortalDocuments } from '../../views/common/client-portal/Documents';
import { PortalMessages } from '../../views/common/client-portal/Messages';
import { ClientProfile } from '../../views/common/client-portal/ClientProfile';
import { ClientLogin } from '../../views/common/client-portal/ClientLogin';
import { ClientIntakes } from '../../views/common/client-portal/ClientIntakes';
import { ClientPortal } from '../../views/client-portal/ClientPortal';
import { POAUpload } from '../../views/common/client-portal/POAUpload';
import { CalendarBoard } from '../../views/common/calendar/CalendarBoard';
import { ProtectedRoute } from '../../components/ProtectedRoute';

const ClientCalendar = () => <CalendarBoard role="CLIENT" />;

// Wrapper component to protect client portal routes - requires CLIENT role
const ProtectedClientLayout = () => (
  <ProtectedRoute requiredRole="CLIENT">
    <ClientLayout />
  </ProtectedRoute>
);

export const clientPortalRoutes: RouteObject[] = [
  {
    path: 'portal/login',
    Component: ClientLogin,
  },
  {
    path: 'portal',
    Component: ProtectedClientLayout,
    children: [
      { index: true, Component: ClientDashboard },
      { path: 'my-intakes', Component: ClientIntakes },
      { path: 'cases', Component: MyCases },
      { path: 'cases/:id', Component: PortalCaseDetail },
      { path: 'calendar', Component: ClientCalendar },
      { path: 'submit-intake', Component: ClientPortal },
      { path: 'invoices', Component: ClientInvoices },
      { path: 'documents', Component: PortalDocuments },
      { path: 'poa', Component: POAUpload },
      { path: 'messages', Component: PortalMessages },
      { path: 'profile', Component: ClientProfile },
    ],
  },
];
