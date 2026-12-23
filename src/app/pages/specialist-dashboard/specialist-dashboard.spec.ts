import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';

import { SpecialistDashboardComponent, WorkPeriod } from './specialist-dashboard';

describe('SpecialistDashboardComponent', () => {
  let component: SpecialistDashboardComponent;
  let fixture: ComponentFixture<SpecialistDashboardComponent>;
  let router: Router;

  beforeEach(async () => {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem('adhd_specialist_work_days');
      localStorage.removeItem('adhd_specialist_active_work_days');
      localStorage.removeItem('adhd_specialist_scheduled_work_days');
      localStorage.removeItem('adhd_specialist_schedule_effective_date');
      localStorage.removeItem('adhd_specialist_appointments');
      localStorage.removeItem('adhd_specialist_profile');
    }

    await TestBed.configureTestingModule({
      imports: [SpecialistDashboardComponent],
      providers: [provideRouter([])]
    }).compileComponents();

    fixture = TestBed.createComponent(SpecialistDashboardComponent);
    component = fixture.componentInstance;
    router = TestBed.inject(Router);
    await fixture.whenStable();
    fixture.detectChanges();
  });

  it('should create the specialist dashboard', () => {
    expect(component).toBeTruthy();
  });

  it('should render RTL layout with title and actions', () => {
    const root = fixture.nativeElement.querySelector('.screen-shell');
    expect(root.getAttribute('dir')).toBe('rtl');
    expect(fixture.nativeElement.textContent).toContain('التقويم والمواعيد');
    expect(fixture.nativeElement.textContent).toContain('إدارة فترات العمل');
    expect(fixture.nativeElement.textContent).toContain('إضافة فترة متاحة');
  });

  it('should calculate the 7 week days starting from Saturday', () => {
    const days = component.calendarDays();
    expect(days.length).toBe(7);
    expect(days[0].key).toBe('saturday');
    expect(days[0].label).toBe('السبت');
    expect(days[6].key).toBe('friday');
    expect(days[6].label).toBe('الجمعة');
  });

  it('should support weekly navigation (next, previous, and today)', () => {
    expect(component.weekOffset()).toBe(0);

    component.changeWeek(1);
    expect(component.weekOffset()).toBe(1);

    component.changeWeek(-2);
    expect(component.weekOffset()).toBe(-1);

    component.goToToday();
    expect(component.weekOffset()).toBe(0);
  });

  it('should switch between weekly and daily view', () => {
    expect(component.viewMode()).toBe('weekly');
    expect(component.visibleCalendarDays().length).toBe(7);

    component.viewMode.set('daily');
    component.selectedCalendarDay.set('wednesday');
    expect(component.visibleCalendarDays().length).toBe(1);
    expect(component.visibleCalendarDays()[0].key).toBe('wednesday');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.daily-agenda')).toBeTruthy();
    expect(fixture.nativeElement.querySelectorAll('.daily-appointment-row').length).toBe(3);
    expect(fixture.nativeElement.textContent).toContain(component.selectedDateLabel());
  });

  it('should navigate by one day in daily mode across week boundaries', () => {
    component.viewMode.set('daily');
    component.selectedCalendarDay.set('saturday');

    component.navigateCalendar(-1);
    expect(component.weekOffset()).toBe(-1);
    expect(component.selectedCalendarDay()).toBe('friday');

    component.navigateCalendar(1);
    expect(component.weekOffset()).toBe(0);
    expect(component.selectedCalendarDay()).toBe('saturday');
  });

  it('should validate and add a new working period without overlaps', () => {
    component.openAddPeriod('sunday');
    component.startTime.set('14:00');
    component.endTime.set('16:00');

    const fakeEvent = { preventDefault: () => {} } as unknown as Event;
    component.savePeriod(fakeEvent);

    const sunday = component.workDays().find((d) => d.key === 'sunday');
    const addedPeriod = sunday?.periods.find((p) => p.startTime === '14:00');
    expect(addedPeriod).toBeTruthy();
    expect(addedPeriod?.endTime).toBe('16:00');
    expect(component.formError()).toBe('');
  });

  it('should reject overlapping working periods on the same day', () => {
    // Sunday already has 09:00 - 13:00
    component.openAddPeriod('sunday');
    component.startTime.set('10:00');
    component.endTime.set('12:00');

    const fakeEvent = { preventDefault: () => {} } as unknown as Event;
    component.savePeriod(fakeEvent);

    expect(component.formError()).toContain('تتداخل مع فترة عمل أخرى');
  });

  it('should reject invalid time range where end time is before start time', () => {
    component.openAddPeriod('monday');
    component.startTime.set('18:00');
    component.endTime.set('16:00');

    const fakeEvent = { preventDefault: () => {} } as unknown as Event;
    component.savePeriod(fakeEvent);

    expect(component.formError()).toContain('وقت نهاية بعد وقت البداية');
  });

  it('should delete a working period if no booked appointments are affected', () => {
    // Add a free period and delete it
    const testPeriod: WorkPeriod = {
      id: 999,
      startTime: '06:00',
      endTime: '08:00',
      status: 'available',
      bookedCount: 0
    };

    component.workDays.update((days) =>
      days.map((d) => (d.key === 'friday' ? { ...d, periods: [testPeriod] } : d))
    );

    component.deletePeriod('friday', testPeriod);

    const friday = component.workDays().find((d) => d.key === 'friday');
    expect(friday?.periods.some((p) => p.id === 999)).toBe(false);
  });

  it('should prevent deleting a working period directly when it has booked appointments and prompt deferral via UI', () => {
    const sunday = component.workDays().find((d) => d.key === 'sunday');
    const bookedPeriod = sunday?.periods[0];
    expect(bookedPeriod).toBeDefined();

    component.deletePeriod('sunday', bookedPeriod!);
    expect(component.formError()).toContain('لا يمكن حذف فترة عمل مرتبطة بمواعيد محجوزة');

    component.requestDeletePeriod('sunday', bookedPeriod!);
    expect(component.dialogView()).toBe('booked-period-alert');
    expect(component.bookedPeriodAction()?.mode).toBe('delete');

    component.proceedBookedPeriodAction();
    expect(component.dialogView()).toBe('manage');
    expect(component.scheduleEffectiveDate()).not.toBe('');
    expect(component.activeWorkDays().find((d) => d.key === 'sunday')?.periods.some((p) => p.id === bookedPeriod!.id)).toBe(true);
    expect(component.workDays().find((d) => d.key === 'sunday')?.periods.some((p) => p.id === bookedPeriod!.id)).toBe(false);
  });

  it('should switch to the Sessions view and filter completed session reports', () => {
    component.setSection('sessions');
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('متابعة الجلسات، إتمام التقارير السريرية');
    expect(component.sessionsTab()).toBe('completed');
    expect(component.filteredSessions().length).toBe(3);

    component.reportFilter.set('incomplete');
    expect(component.filteredSessions().length).toBe(2);

    component.reportFilter.set('completed');
    expect(component.filteredSessions().length).toBe(1);

    component.sessionsTab.set('upcoming');
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('بدء الجلسة');
  });

  it('should render Figma booked session details actions including start, case file, and cancel', () => {
    const booked = component.appointments().find((apt) => apt.status === 'booked')!;
    component.openSessionDetails(booked);
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent;
    expect(text).toContain('بدء الجلسة');
    expect(text).toContain('عرض ملف الحالة');
    expect(text).toContain('إلغاء الجلسة');
    expect(text).toContain(booked.patientName);
    expect(text).toContain(component.formattedSessionDate(booked));
    expect(text).toContain(component.sessionDuration(booked));
    expect((fixture.nativeElement.querySelector('.session-start-button') as HTMLButtonElement).disabled).toBe(false);
    expect(fixture.nativeElement.querySelector('[role="dialog"]')!.getAttribute('aria-labelledby'))
      .toBe('session-details-title');
  });

  it('should open the matching appointment modal when a weekly calendar card is clicked', () => {
    const booked = component.appointments().find((apt) => apt.status === 'booked')!;
    const card = Array.from(
      fixture.nativeElement.querySelectorAll('.appointment-card') as NodeListOf<HTMLButtonElement>
    ).find((button) => button.getAttribute('aria-label')?.includes(booked.patientName));

    expect(card).toBeTruthy();
    card?.click();
    fixture.detectChanges();

    expect(component.selectedAppointment()?.id).toBe(booked.id);
    expect(fixture.nativeElement.textContent).toContain(booked.patientName);
    expect(component.dialogView()).toBe('session-details');
  });

  it('should disable starting a session when its status makes it unavailable', () => {
    const appointment = component.appointments().find((apt) => apt.status === 'completed')!;
    component.openSessionDetails(appointment);
    fixture.detectChanges();

    expect((fixture.nativeElement.querySelector('.session-start-button') as HTMLButtonElement).disabled).toBe(true);
  });

  it('should allow a booked session to start and finish, then require a report', () => {
    const appointment = component.appointments().find((apt) => apt.status === 'booked')!;
    const navigateSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    component.openSessionDetails(appointment);
    fixture.detectChanges();

    const startButton = fixture.nativeElement.querySelector('.session-start-button') as HTMLButtonElement;
    expect(startButton.disabled).toBe(false);
    startButton.click();
    fixture.detectChanges();

    expect(component.appointments().find((apt) => apt.id === appointment.id)?.status).toBe('in_progress');
    expect(navigateSpy).toHaveBeenCalledWith(['/session', appointment.id], {
      state: { appointment: expect.objectContaining({ status: 'in_progress' }) }
    });
    component.sessionsTab.set('upcoming');
    expect(component.filteredSessions().some((apt) => apt.id === appointment.id)).toBe(true);
    expect(fixture.nativeElement.textContent).toContain('إنهاء الجلسة');

    const finishButton = Array.from(
      fixture.nativeElement.querySelectorAll('.session-primary-button') as NodeListOf<HTMLButtonElement>
    ).find((button) => button.textContent?.includes('إنهاء الجلسة')) as HTMLButtonElement;
    finishButton.click();
    fixture.detectChanges();

    const finished = component.appointments().find((apt) => apt.id === appointment.id);
    expect(finished?.status).toBe('completed');
    expect(finished?.reportStatus).toBe('pending');
    component.sessionsTab.set('completed');
    expect(component.filteredSessions().some((apt) => apt.id === appointment.id)).toBe(true);
    expect(fixture.nativeElement.textContent).toContain('كتابة التقرير');
  });

  it('should reject starting a session that is already completed', () => {
    const appointment = component.appointments().find((apt) => apt.status === 'completed')!;

    component.startSession(appointment.id);

    expect(component.appointments().find((apt) => apt.id === appointment.id)?.status).toBe('completed');
    expect(component.sessionActionNotice()).toContain('حسب حالتها الحالية');
  });

  it('should create a valid appointment within working hours', () => {
    component.openAddAppointment('sunday');
    component.appointmentPatientName.set('طارق سامي');
    component.appointmentStartTime.set('12:00');
    component.appointmentEndTime.set('13:00');
    component.appointmentStatus.set('booked');

    const fakeEvent = { preventDefault: () => {} } as unknown as Event;
    component.saveAppointment(fakeEvent);

    const apt = component.appointments().find((a) => a.patientName === 'طارق سامي');
    expect(apt).toBeTruthy();
    expect(apt?.startTime).toBe('12:00');
    expect(component.appointmentFormError()).toBe('');
  });

  it('should reject appointment outside specialist working hours', () => {
    // Friday has no working periods
    component.openAddAppointment('friday');
    component.appointmentPatientName.set('مريض تجريبي');
    component.appointmentStartTime.set('10:00');
    component.appointmentEndTime.set('11:00');

    // Or Thursday which has 17:00 - 21:00, pick 08:00 - 09:00
    component.appointmentDayKey.set('thursday');
    component.appointmentDateStr.set(
      component.calendarDays().find((day) => day.key === 'thursday')!.fullDateStr
    );
    component.appointmentStartTime.set('08:00');
    component.appointmentEndTime.set('09:00');

    const fakeEvent = { preventDefault: () => {} } as unknown as Event;
    component.saveAppointment(fakeEvent);

    expect(component.appointmentFormError()).toContain('يقع خارج فترات العمل');
  });

  it('should reject appointment overlapping with an existing appointment', () => {
    // Sunday already has 10:00 - 11:00 booked for 'أحمد محمود'
    component.openAddAppointment('sunday');
    component.appointmentPatientName.set('مريض جديد');
    component.appointmentStartTime.set('10:30');
    component.appointmentEndTime.set('11:30');
    component.appointmentDateStr.set(component.appointments()[0].dateStr);

    const fakeEvent = { preventDefault: () => {} } as unknown as Event;
    component.saveAppointment(fakeEvent);

    expect(component.appointmentFormError()).toContain('يوجد موعد آخر محجوز بالفعل');
  });

  it('should delete and cancel appointments', () => {
    const initialCount = component.appointments().length;
    const testApt = component.appointments()[0];

    component.cancelAppointment(testApt.id);
    const updated = component.appointments().find((a) => a.id === testApt.id);
    expect(updated?.status).toBe('cancelled');

    component.deleteAppointment(testApt.id);
    expect(component.appointments().length).toBe(initialCount - 1);
  });

  it('should require confirmation before cancelling a session', () => {
    const appointment = component.appointments()[0];

    component.openSessionDetails(appointment);
    component.openCancellationConfirmation();

    expect(component.dialogView()).toBe('cancel-confirmation');
    expect(component.appointments().find((item) => item.id === appointment.id)?.status).toBe('booked');

    component.cancelAppointment(appointment.id);
    expect(component.appointments().find((item) => item.id === appointment.id)?.status).toBe('cancelled');
  });

  it('should keep the session and confirmation open when local persistence fails', () => {
    const appointment = component.appointments()[0];
    component.openSessionDetails(appointment);
    component.openCancellationConfirmation();
    const storageSpy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('Storage unavailable');
    });

    try {
      component.cancelAppointment(appointment.id);

      expect(component.appointments().find((item) => item.id === appointment.id)?.status).toBe('booked');
      expect(component.dialogView()).toBe('cancel-confirmation');
      expect(component.cancellationError()).toContain('تعذر حفظ');
    } finally {
      storageSpy.mockRestore();
    }
  });

  it('should navigate to the selected patient case with that appointment data', () => {
    const appointment = component.appointments()[0];
    const navigateSpy = vi.spyOn(router, 'navigate');

    component.openPatientCase(appointment);

    expect(navigateSpy).toHaveBeenCalledWith(['/patient-case', appointment.id], {
      state: { appointment }
    });
  });

  it('should confirm only a pending session', () => {
    const appointment = component.appointments()[0];

    component.confirmAppointment(appointment.id);
    expect(component.appointments().find((item) => item.id === appointment.id)?.status).toBe('confirmed');

    component.confirmAppointment(appointment.id);
    expect(component.sessionActionNotice()).toContain('لا يمكن تأكيد هذه الجلسة');
  });

  it('should prevent cancelling completed sessions', () => {
    const completed = component.appointments().find((appointment) => appointment.status === 'completed')!;

    component.cancelAppointment(completed.id);

    expect(component.appointments().find((appointment) => appointment.id === completed.id)?.status).toBe('completed');
    expect(component.updateNotice()).toContain('لا يمكن إلغاء جلسة مكتملة');
  });

  it('should complete and display a report once for a completed session', () => {
    const completed = component.appointments().find((appointment) => appointment.status === 'completed' && appointment.reportStatus !== 'completed')!;
    const navigateSpy = vi.spyOn(router, 'navigate');
    component.openSessionDetails(completed);
    fixture.detectChanges();

    const reportButton = Array.from(
      fixture.nativeElement.querySelectorAll('.session-primary-button') as NodeListOf<HTMLButtonElement>
    ).find((button) => button.textContent?.includes('كتابة التقرير')) as HTMLButtonElement;
    expect(reportButton).toBeTruthy();
    reportButton.click();
    fixture.detectChanges();

    expect(component.dialogView()).toBe('report-editor');
    expect(component.selectedAppointment()?.id).toBe(completed.id);
    expect(fixture.nativeElement.querySelector('[role="dialog"]')!.getAttribute('aria-labelledby'))
      .toBe('report-editor-title');
    expect(navigateSpy).not.toHaveBeenCalled();

    component.reportDraft.set('ملخص الجلسة وخطة المتابعة.');

    component.saveReport({ preventDefault: () => {} } as unknown as Event);

    const updated = component.appointments().find((appointment) => appointment.id === completed.id);
    expect(updated?.reportStatus).toBe('completed');
    expect(updated?.reportText).toBe('ملخص الجلسة وخطة المتابعة.');
    expect(component.dialogView()).toBe('report-view');
    const storedAppointments = typeof localStorage === 'undefined'
      ? '[]'
      : localStorage.getItem('adhd_specialist_appointments') ?? '[]';
    const persistedAppointments = JSON.parse(storedAppointments) as Array<{ reportText?: string }>;
    expect(persistedAppointments.find((appointment) => appointment.reportText)).toBeUndefined();

    component.dialogView.set('session-details');
    component.openReportEditor();
    expect(component.dialogView()).toBe('session-details');
  });

  it('should redirect incomplete profiles to the missing registration step', () => {
    const navigateSpy = vi.spyOn(router, 'navigate');

    component.navigateToIncompleteStep(7);

    expect(navigateSpy).toHaveBeenCalledWith(['/specialist-register'], {
      queryParams: { step: 7 }
    });
  });

  it('should retain the active schedule until confirmed changes take effect next week', () => {
    const period: WorkPeriod = {
      id: 1000,
      startTime: '08:00',
      endTime: '10:00',
      status: 'available',
      bookedCount: 0
    };
    component.workDays.update((days) =>
      days.map((day) => day.key === 'friday' ? { ...day, periods: [period] } : day)
    );
    expect(component.scheduleHasChanges()).toBe(true);
    expect(component.calendarDays().find((day) => day.key === 'friday')?.workPeriods).toHaveLength(0);

    component.openApplyScheduleDialog();
    expect(component.dialogView()).toBe('apply-schedule');

    component.confirmApplySchedule();
    expect(component.dialogView()).toBeNull();
    expect(component.updateNotice()).toContain('سيبدأ تطبيق التعديلات من الأسبوع القادم');
    expect(component.activeWorkDays().find((day) => day.key === 'friday')?.periods).toHaveLength(0);

    component.changeWeek(1);
    expect(component.calendarDays().find((day) => day.key === 'friday')?.workPeriods[0].startTime).toBe('08:00');

    component.workDays.update((days) =>
      days.map((day) =>
        day.key === 'friday'
          ? { ...day, periods: day.periods.map((item) => ({ ...item, startTime: '08:30' })) }
          : day
      )
    );
    expect(component.scheduleHasChanges()).toBe(true);
    expect(component.calendarDays().find((day) => day.key === 'friday')?.workPeriods[0].startTime).toBe('08:00');

    component.openApplyScheduleDialog();
    component.confirmApplySchedule();
    expect(component.calendarDays().find((day) => day.key === 'friday')?.workPeriods[0].startTime).toBe('08:30');
  });
});
