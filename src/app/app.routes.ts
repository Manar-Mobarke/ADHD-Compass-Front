import { Routes } from '@angular/router';
import { Home } from './pages/home/home';

export const routes: Routes = [
  {
    path: '',
    component: Home
  },
  {
    path: 'specialists',
    loadComponent: () =>
      import('./pages/specialists-directory/specialists-directory').then(
        (module) => module.SpecialistsDirectoryComponent
      )
  },
  {
    path: 'specialist-dashboard',
    loadComponent: () =>
      import('./pages/specialist-dashboard/specialist-dashboard').then(
        (module) => module.SpecialistDashboardComponent
      )
  },
  {
    path: 'report/:appointmentId/:mode',
    loadComponent: () =>
      import('./pages/report-workspace/report-workspace').then(
        (module) => module.ReportWorkspaceComponent
      )
  },
  {
    path: 'patient-case/:appointmentId',
    loadComponent: () =>
      import('./pages/appointment-workspace/appointment-workspace').then(
        (module) => module.AppointmentWorkspaceComponent
      ),
    data: { workspaceView: 'patient-case' }
  },
  {
    path: 'patient-history/:appointmentId',
    loadComponent: () =>
      import('./pages/appointment-workspace/appointment-workspace').then(
        (module) => module.AppointmentWorkspaceComponent
      ),
    data: { workspaceView: 'history' }
  },
  {
    path: 'session/:appointmentId',
    loadComponent: () =>
      import('./pages/appointment-workspace/appointment-workspace').then(
        (module) => module.AppointmentWorkspaceComponent
      ),
    data: { workspaceView: 'session' }
  },
  {
    path: 'register',
    loadComponent: () =>
      import('./pages/registration-type-selection/registration-type-selection').then(
        (module) => module.RegistrationTypeSelectionComponent
      )
  },
  {
    path: 'login',
    loadComponent: () =>
      import('./pages/sign-in/sign-in').then((module) => module.SignInComponent)
  },
  {
    path: 'self-register',
    loadComponent: () =>
      import('./pages/account-registration/account-registration').then(
        (module) => module.AccountRegistrationComponent
      ),
    data: { accountType: 'self' }
  },
  {
    path: 'parent-register',
    loadComponent: () =>
      import('./pages/account-registration/account-registration').then(
        (module) => module.AccountRegistrationComponent
      ),
    data: { accountType: 'parent' }
  },
  {
    path: 'specialist-register',
    loadComponent: () =>
      import('./pages/specialist-registration/specialist-registration').then(
        (module) => module.SpecialistRegistrationComponent
      )
  },
  {
    path: '**',
    redirectTo: ''
  }
];