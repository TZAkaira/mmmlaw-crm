import { RouteObject } from 'react-router';
import { AdminLogin } from '../../views/auth/AdminLogin';
import { UserLogin } from '../../views/auth/UserLogin';
import { Signup } from '../../views/auth/Signup';
import { ForgotPassword } from '../../views/auth/ForgotPassword';
import { ClientLogin } from '../../views/common/client-portal/ClientLogin';
import { ClientForgotPassword } from '../../views/common/client-portal/ClientForgotPassword';

export const authRoutes: RouteObject[] = [
  { path: 'login', Component: AdminLogin },
  { path: 'user-login', Component: UserLogin },
  { path: 'signup', Component: Signup },
  { path: 'forgot-password', Component: ForgotPassword },
  { path: 'portal/login', Component: ClientLogin },
  { path: 'portal/forgot-password', Component: ClientForgotPassword },
];
