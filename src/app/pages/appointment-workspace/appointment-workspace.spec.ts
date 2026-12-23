import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router } from '@angular/router';
import type { Appointment } from '../specialist-dashboard/specialist-dashboard';
import { AppointmentWorkspaceComponent } from './appointment-workspace';

describe('AppointmentWorkspaceComponent', () => {
  const appointment: Appointment = {
    id: 501,
    patientName: 'أحمد محمود',
    patientAge: 9,
    patientPhone: '01011223344',
    dayKey: 'sunday',
    dateStr: '2026-11-30',
    startTime: '10:30',
    endTime: '11:15',
    sessionType: 'online',
    status: 'in_progress',
    notes: 'متابعة دورية'
  };
  const routeMock = {
    snapshot: {
      data: { workspaceView: 'patient-case' },
      paramMap: { get: () => String(appointment.id) }
    }
  };
  const routerMock = {
    getCurrentNavigation: () => null,
    navigate: vi.fn().mockResolvedValue(true)
  };
  let fixture: ComponentFixture<AppointmentWorkspaceComponent>;

  beforeEach(async () => {
    localStorage.removeItem('adhd_specialist_appointments');
    routeMock.snapshot.data.workspaceView = 'patient-case';
    await TestBed.configureTestingModule({
      imports: [AppointmentWorkspaceComponent],
      providers: [
        { provide: ActivatedRoute, useValue: routeMock },
        { provide: Router, useValue: routerMock }
      ]
    }).compileComponents();
  });

  afterEach(() => {
    localStorage.removeItem('adhd_specialist_appointments');
    vi.clearAllMocks();
  });

  it('should render the selected patient and appointment details from saved data', () => {
    localStorage.setItem('adhd_specialist_appointments', JSON.stringify([appointment]));
    fixture = TestBed.createComponent(AppointmentWorkspaceComponent);
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent as string;
    expect(fixture.nativeElement.querySelectorAll('app-specialist-sidebar')).toHaveLength(1);
    expect(fixture.nativeElement.querySelector('.dashboard-sidebar')).not.toBeNull();
    expect(text).toContain(appointment.patientName);
    expect(text).toContain('9 سنوات');
    expect(text).toContain('ملف الحالة');
    expect(text).toContain('متابعة دورية');
  });

  it('should return to the requested dashboard section from the shared sidebar', () => {
    localStorage.setItem('adhd_specialist_appointments', JSON.stringify([appointment]));
    fixture = TestBed.createComponent(AppointmentWorkspaceComponent);

    fixture.componentInstance.navigateFromSidebar('sessions');

    expect(routerMock.navigate).toHaveBeenCalledWith(['/specialist-dashboard'], {
      state: { activeSection: 'sessions' }
    });
  });

  it('should navigate to a dedicated full-history route', () => {
    localStorage.setItem('adhd_specialist_appointments', JSON.stringify([appointment]));
    fixture = TestBed.createComponent(AppointmentWorkspaceComponent);

    fixture.componentInstance.viewAllHistory();

    expect(routerMock.navigate).toHaveBeenCalledWith(
      ['/patient-history', appointment.id],
      { state: { appointment } }
    );
  });

  it('should label a report with no saved draft as not started', () => {
    fixture = TestBed.createComponent(AppointmentWorkspaceComponent);

    expect(fixture.componentInstance.reportStatusLabel(appointment)).toBe('لم يبدأ');
  });

  it('should finish a running session and return to the dashboard', () => {
    routeMock.snapshot.data.workspaceView = 'session';
    localStorage.setItem('adhd_specialist_appointments', JSON.stringify([appointment]));
    fixture = TestBed.createComponent(AppointmentWorkspaceComponent);
    const component = fixture.componentInstance;

    component.finishSession();

    const savedAppointments = JSON.parse(
      localStorage.getItem('adhd_specialist_appointments') ?? '[]'
    ) as Appointment[];
    expect(savedAppointments[0].status).toBe('completed');
    expect(routerMock.navigate).toHaveBeenCalledWith(['/specialist-dashboard']);
  });
});
