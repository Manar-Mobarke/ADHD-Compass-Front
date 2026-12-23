import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router } from '@angular/router';
import { ReportSessionStore } from '../../services/report-session-store';
import type { Appointment } from '../specialist-dashboard/specialist-dashboard';
import { ReportWorkspaceComponent } from './report-workspace';

describe('ReportWorkspaceComponent', () => {
  const appointment: Appointment = {
    id: 501,
    patientName: 'أحمد محمود',
    patientAge: 9,
    dayKey: 'sunday',
    dateStr: '2026-11-30',
    startTime: '10:30',
    endTime: '11:15',
    sessionType: 'online',
    status: 'completed',
    reportStatus: 'pending'
  };
  let routeMode: 'create' | 'edit' | 'view' = 'create';
  let routeAppointment = appointment;
  const routeMock = {
    snapshot: {
      paramMap: {
        get: (name: string) => name === 'appointmentId' ? String(appointment.id) : routeMode
      }
    }
  };
  const routerMock = {
    getCurrentNavigation: () => ({ extras: { state: { appointment: routeAppointment } } }),
    navigate: vi.fn().mockResolvedValue(true)
  };
  let fixture: ComponentFixture<ReportWorkspaceComponent>;

  beforeEach(async () => {
    routeMode = 'create';
    routeAppointment = appointment;
    localStorage.removeItem('adhd_specialist_appointments');
    await TestBed.configureTestingModule({
      imports: [ReportWorkspaceComponent],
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

  it('should render a create-report page within the shared specialist dashboard shell', () => {
    localStorage.setItem('adhd_specialist_appointments', JSON.stringify([appointment]));
    fixture = TestBed.createComponent(ReportWorkspaceComponent);
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('كتابة التقرير');
    expect(fixture.nativeElement.querySelector('app-specialist-sidebar')).not.toBeNull();
    expect(fixture.nativeElement.querySelectorAll('textarea')).toHaveLength(2);
  });

  it('should describe the stored session type without assuming every session is an assessment', () => {
    fixture = TestBed.createComponent(ReportWorkspaceComponent);
    const component = fixture.componentInstance;

    expect(component.reportSessionKindLabel({ ...appointment, sessionKind: 'assessment' })).toBe('جلسة تقييم');
    expect(component.reportSessionKindLabel({ ...appointment, sessionKind: 'follow_up' })).toBe('جلسة متابعة');
    expect(component.reportSessionKindLabel(appointment)).toBe('الجلسة');
  });

  it('should save a draft in session memory without persisting report text', () => {
    const unrelated: Appointment = {
      ...appointment,
      id: 502,
      patientName: 'سلمى حسن',
      status: 'booked',
      reportStatus: undefined,
      reportText: undefined
    };
    localStorage.setItem('adhd_specialist_appointments', JSON.stringify([appointment, unrelated]));
    fixture = TestBed.createComponent(ReportWorkspaceComponent);
    const component = fixture.componentInstance;
    const reportStore = TestBed.inject(ReportSessionStore);
    component.reportDraft.set('ملاحظات سريرية.');
    component.familyDraft.set('توصيات للأسرة.');

    component.saveReport(false);

    const saved = JSON.parse(localStorage.getItem('adhd_specialist_appointments') ?? '[]') as Appointment[];
    expect(saved).toHaveLength(2);
    expect(saved[0].reportStatus).toBe('pending');
    expect(saved[0].reportText).toBeUndefined();
    expect(saved[1].id).toBe(unrelated.id);
    expect(reportStore.apply(appointment).reportStatus).toBe('draft');
    expect(reportStore.apply(appointment).reportText).toBe('ملاحظات سريرية.\n\n--- الأسرة / الأهل ---\nتوصيات للأسرة.');
    expect(component.mode()).toBe('edit');
    expect(routerMock.navigate).toHaveBeenCalledWith(['/report', appointment.id, 'edit'], {
      replaceUrl: true,
      state: { appointment: expect.objectContaining({ reportStatus: 'draft' }) }
    });
  });

  it('should approve a report and switch to its read-only view', () => {
    localStorage.setItem('adhd_specialist_appointments', JSON.stringify([appointment]));
    fixture = TestBed.createComponent(ReportWorkspaceComponent);
    const component = fixture.componentInstance;
    component.reportDraft.set('ملخص الجلسة.');

    component.saveReport(true);

    expect(component.mode()).toBe('view');
    expect(component.isReadOnly).toBe(true);
    const saved = JSON.parse(localStorage.getItem('adhd_specialist_appointments') ?? '[]') as Appointment[];
    expect(saved[0].reportStatus).toBe('pending');
    expect(saved[0].reportText).toBeUndefined();
    expect(routerMock.navigate).toHaveBeenCalledWith(['/report', appointment.id, 'view'], {
      replaceUrl: true,
      state: { appointment: expect.objectContaining({ reportStatus: 'completed' }) }
    });
  });

  it('should render a completed report as read-only content', () => {
    routeMode = 'view';
    const completed = {
      ...appointment,
      reportStatus: 'completed' as const,
      reportText: 'ملخص الحالة.\n\n--- الأسرة / الأهل ---\nتوصيات الأسرة.'
    };
    routeAppointment = completed;
    localStorage.setItem('adhd_specialist_appointments', JSON.stringify([completed]));
    fixture = TestBed.createComponent(ReportWorkspaceComponent);
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('عرض التقرير');
    expect(fixture.nativeElement.textContent).toContain('ملخص الحالة.');
    expect(fixture.nativeElement.textContent).toContain('توصيات الأسرة.');
    expect(fixture.nativeElement.querySelector('textarea')).toBeNull();
  });
});
