import { Component, computed, signal, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { SpecialistSidebarComponent } from '../../components/specialist-sidebar/specialist-sidebar';

export type DayKey = 'saturday' | 'sunday' | 'monday' | 'tuesday' | 'wednesday' | 'thursday' | 'friday';
export type PeriodStatus = 'available' | 'closed';
export type CalendarStatus = 'completed' | 'in_progress' | 'booked' | 'confirmed' | 'available' | 'cancelled';
export type SessionType = 'online' | 'in_person';
export type SessionKind = 'assessment' | 'follow_up';
export type ReportStatus = 'pending' | 'draft' | 'completed';
export type DashboardSection = 'calendar' | 'sessions';
export type SessionsTab = 'upcoming' | 'completed' | 'cancelled';
export type ReportFilter = 'all' | 'incomplete' | 'completed';

const JS_DAY_INDEX: Record<DayKey, number> = {
  sunday: 0,
  monday: 1,
  tuesday: 2,
  wednesday: 3,
  thursday: 4,
  friday: 5,
  saturday: 6
};

const SATURDAY_WEEK_ORDER: readonly DayKey[] = [
  'saturday',
  'sunday',
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday'
];

function getWeekStartSaturday(referenceDate: Date = new Date()): Date {
  const saturday = new Date(referenceDate);
  const diffFromSaturday = (referenceDate.getDay() + 1) % 7;
  saturday.setDate(referenceDate.getDate() - diffFromSaturday);
  saturday.setHours(0, 0, 0, 0);
  return saturday;
}

function getCurrentWeekDate(dayKey: DayKey): string {
  const date = getWeekStartSaturday();
  date.setDate(date.getDate() + SATURDAY_WEEK_ORDER.indexOf(dayKey));
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export interface WorkPeriod {
  id: number;
  startTime: string; // e.g. "09:00"
  endTime: string;   // e.g. "13:00"
  status: PeriodStatus;
  bookedCount?: number;
}

export interface WorkDay {
  key: DayKey;
  label: string;
  periods: WorkPeriod[];
}

export interface Appointment {
  id: number;
  patientName: string;
  patientAge?: number;
  patientPhone?: string;
  dayKey: DayKey;
  dateStr: string; // YYYY-MM-DD
  startTime: string; // HH:mm e.g. "09:00"
  endTime: string;   // HH:mm e.g. "10:00"
  sessionType: SessionType;
  sessionKind?: SessionKind;
  isDiagnosed?: boolean;
  status: CalendarStatus;
  notes?: string;
  reportStatus?: ReportStatus;
  reportText?: string;
}

export interface DayOption {
  key: DayKey;
  label: string;
  unavailable?: boolean;
}

export interface CalendarDayView {
  key: DayKey;
  label: string;
  date: number;
  month: number;
  year: number;
  fullDateStr: string;
  isToday: boolean;
  active: boolean;
  appointments: Appointment[];
  workPeriods: WorkPeriod[];
  totalSlots: number;
  bookedSlots: number;
  availableSlots: number;
  completedSlots: number;
  cancelledSlots: number;
}

export interface SpecialistProfileStatus {
  isComplete: boolean;
  completionPercentage: number;
  specialistName: string;
  specialistTitle: string;
  missingSteps: { step: number; name: string }[];
}

@Component({
  selector: 'app-specialist-dashboard',
  standalone: true,
  imports: [CommonModule, SpecialistSidebarComponent],
  templateUrl: './specialist-dashboard.html',
  styleUrl: './specialist-dashboard.css'
})
export class SpecialistDashboardComponent implements OnInit {
  // Navigation & View Signals
  readonly activeSection = signal<DashboardSection>('calendar');
  readonly sessionsTab = signal<SessionsTab>('completed');
  readonly reportFilter = signal<ReportFilter>('all');
  readonly dialogView = signal<
    'manage' | 'add-period' | 'apply-schedule' | 'appointment' | 'session-details' |
    'cancel-confirmation' | 'delete-appointment-confirmation' | 'report-editor' | 'report-view' |
    'delete-period-confirmation' | 'booked-period-alert' | null
  >(null);
  readonly viewMode = signal<'daily' | 'weekly'>('weekly');
  readonly weekOffset = signal(0);
  // selectedCalendarDay defaults to today's day key
  private static getTodayDayKey(): DayKey {
    const keys: DayKey[] = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
    return keys[new Date().getDay()];
  }
  readonly selectedCalendarDay = signal<DayKey>(SpecialistDashboardComponent.getTodayDayKey());

  // Form Signals - Working Period
  readonly selectedDay = signal<DayKey>('thursday');
  readonly startTime = signal('16:00');
  readonly endTime = signal('20:00');
  readonly editingPeriodId = signal<number | null>(null);
  readonly formError = signal('');
  readonly updateNotice = signal('');
  readonly sessionActionNotice = signal('');
  readonly cancellationError = signal('');
  readonly selectedAppointmentId = signal<number | null>(null);
  readonly reportDraft = signal('');
  readonly reportFamilyDraft = signal('');
  readonly reportTextDir = signal<'rtl' | 'ltr'>('rtl');
  readonly reportChildBold = signal(false);
  readonly reportFamilyBold = signal(false);
  readonly deletePeriodTarget = signal<{ day: DayKey; period: WorkPeriod } | null>(null);
  readonly bookedPeriodAction = signal<{
    mode: 'edit' | 'delete';
    day: DayKey;
    period: WorkPeriod;
    bookedCount: number;
  } | null>(null);
  readonly scheduleEffectiveDate = signal('');

  // Form Signals - Appointment
  readonly appointmentPatientName = signal('');
  readonly appointmentPatientPhone = signal('');
  readonly appointmentDayKey = signal<DayKey>('sunday');
  readonly appointmentDateStr = signal('');
  readonly appointmentStartTime = signal('09:00');
  readonly appointmentEndTime = signal('10:00');
  readonly appointmentSessionType = signal<SessionType>('online');
  readonly appointmentStatus = signal<CalendarStatus>('booked');
  readonly appointmentNotes = signal('');
  readonly editingAppointmentId = signal<number | null>(null);
  readonly appointmentFormError = signal('');

  // Copy schedule target week
  readonly targetCopyWeekOffset = signal(1);

  // Profile completion status
  readonly profileStatus = signal<SpecialistProfileStatus>({
    isComplete: true,
    completionPercentage: 100,
    specialistName: 'د. عمر الشريف',
    specialistTitle: 'أخصائي نفسي سريري',
    missingSteps: []
  });

  // Base calendar days of the week starting from Saturday (RTL Figma standard)
  readonly dayOptions: readonly DayOption[] = [
    { key: 'saturday', label: 'السبت' },
    { key: 'sunday', label: 'الأحد' },
    { key: 'monday', label: 'الإثنين' },
    { key: 'tuesday', label: 'الثلاثاء' },
    { key: 'wednesday', label: 'الأربعاء' },
    { key: 'thursday', label: 'الخميس' },
    { key: 'friday', label: 'الجمعة' }
  ];

  // Working Hours per day
  readonly workDays = signal<WorkDay[]>([
    {
      key: 'sunday',
      label: 'الأحد',
      periods: [
        { id: 1, startTime: '09:00', endTime: '13:00', status: 'available', bookedCount: 2 },
        { id: 2, startTime: '17:00', endTime: '21:00', status: 'available', bookedCount: 1 }
      ]
    },
    {
      key: 'monday',
      label: 'الإثنين',
      periods: [
        { id: 3, startTime: '16:00', endTime: '20:00', status: 'available', bookedCount: 1 }
      ]
    },
    {
      key: 'tuesday',
      label: 'الثلاثاء',
      periods: [
        { id: 4, startTime: '17:00', endTime: '21:00', status: 'available', bookedCount: 2 }
      ]
    },
    {
      key: 'wednesday',
      label: 'الأربعاء',
      periods: [
        { id: 5, startTime: '10:00', endTime: '14:00', status: 'available', bookedCount: 1 },
        { id: 6, startTime: '16:00', endTime: '20:00', status: 'available', bookedCount: 2 }
      ]
    },
    {
      key: 'thursday',
      label: 'الخميس',
      periods: [
        { id: 7, startTime: '17:00', endTime: '21:00', status: 'available', bookedCount: 1 }
      ]
    },
    {
      key: 'friday',
      label: 'الجمعة',
      periods: []
    },
    {
      key: 'saturday',
      label: 'السبت',
      periods: []
    }
  ]);
  readonly activeWorkDays = signal<WorkDay[]>(this.workDays());
  readonly scheduledWorkDays = signal<WorkDay[] | null>(null);
  readonly scheduleHasChanges = computed(() => {
    const normalize = (days: WorkDay[]) =>
      days.map((day) => ({
        key: day.key,
        periods: day.periods.map(({ id, startTime, endTime, status }) => ({ id, startTime, endTime, status }))
      }));
    const baseline = this.scheduleEffectiveDate()
      ? this.scheduledWorkDays() ?? this.activeWorkDays()
      : this.activeWorkDays();
    return JSON.stringify(normalize(this.workDays())) !== JSON.stringify(normalize(baseline));
  });
  readonly selectedAppointment = computed(() =>
    this.appointments().find((appointment) => appointment.id === this.selectedAppointmentId()) ?? null
  );

  // Appointments Signal
  readonly appointments = signal<Appointment[]>([
    {
      id: 101,
      patientName: 'أحمد محمود',
      patientAge: 9,
      patientPhone: '01011223344',
      dayKey: 'sunday',
      dateStr: getCurrentWeekDate('sunday'),
      startTime: '10:00',
      endTime: '11:00',
      sessionType: 'online',
      sessionKind: 'assessment',
      isDiagnosed: true,
      status: 'booked',
      notes: 'متابعة دورية لاضطراب تشتت الانتباه'
    },
    {
      id: 102,
      patientName: 'فترة استشارة متاحة',
      dayKey: 'sunday',
      dateStr: getCurrentWeekDate('sunday'),
      startTime: '13:00',
      endTime: '14:00',
      sessionType: 'online',
      status: 'available'
    },
    {
      id: 103,
      patientName: 'كريم خالد',
      patientAge: 11,
      patientPhone: '01022334455',
      dayKey: 'saturday',
      dateStr: getCurrentWeekDate('saturday'),
      startTime: '09:00',
      endTime: '10:00',
      sessionType: 'in_person',
      status: 'completed',
      reportStatus: 'pending',
      notes: 'جلسة تقييم وتعديل سلوك'
    },
    {
      id: 104,
      patientName: 'مريم علي',
      patientAge: 12,
      patientPhone: '01033445566',
      dayKey: 'saturday',
      dateStr: getCurrentWeekDate('saturday'),
      startTime: '11:30',
      endTime: '12:30',
      sessionType: 'online',
      status: 'booked',
      notes: 'جلسة استشارية أولى'
    },
    {
      id: 105,
      patientName: 'سلمى حسن',
      patientAge: 9,
      patientPhone: '01044556677',
      dayKey: 'monday',
      dateStr: getCurrentWeekDate('monday'),
      startTime: '09:30',
      endTime: '10:30',
      sessionType: 'online',
      sessionKind: 'assessment',
      isDiagnosed: true,
      status: 'booked',
      notes: 'متابعة الخطة العلاجية'
    },
    {
      id: 106,
      patientName: 'فترة متاحة للحجز',
      dayKey: 'monday',
      dateStr: getCurrentWeekDate('monday'),
      startTime: '15:00',
      endTime: '16:00',
      sessionType: 'online',
      status: 'available'
    },
    {
      id: 107,
      patientName: 'ياسين أحمد',
      patientAge: 10,
      patientPhone: '01055667788',
      dayKey: 'tuesday',
      dateStr: getCurrentWeekDate('tuesday'),
      startTime: '13:00',
      endTime: '14:00',
      sessionType: 'online',
      sessionKind: 'follow_up',
      status: 'booked'
    },
    {
      id: 108,
      patientName: 'ليلى كريم',
      patientAge: 28,
      patientPhone: '01066778899',
      dayKey: 'tuesday',
      dateStr: getCurrentWeekDate('tuesday'),
      startTime: '11:00',
      endTime: '12:00',
      sessionType: 'in_person',
      status: 'completed',
      reportStatus: 'draft',
      reportText: 'مسودة أولية لتقرير الجلسة.',
      notes: 'تمت الجلسة بنجاح'
    },
    {
      id: 109,
      patientName: 'يوسف طارق',
      patientAge: 14,
      patientPhone: '01077889900',
      dayKey: 'wednesday',
      dateStr: getCurrentWeekDate('wednesday'),
      startTime: '14:00',
      endTime: '14:45',
      sessionType: 'online',
      status: 'completed',
      reportStatus: 'completed',
      reportText: 'خطة متابعة سلوكية وتقييم أولي مكتمل.',
      notes: 'جلسة تشخيص ومقابلة الأهل'
    },
    {
      id: 110,
      patientName: 'نور الدين محمود',
      patientAge: 8,
      patientPhone: '01077889901',
      dayKey: 'wednesday',
      dateStr: getCurrentWeekDate('wednesday'),
      startTime: '16:00',
      endTime: '17:00',
      sessionType: 'online',
      status: 'booked',
      notes: 'جلسة تشخيص ومقابلة الأهل'
    },
    {
      id: 111,
      patientName: 'مريم سامي',
      patientAge: 11,
      patientPhone: '01088990011',
      dayKey: 'wednesday',
      dateStr: getCurrentWeekDate('wednesday'),
      startTime: '17:00',
      endTime: '18:00',
      sessionType: 'online',
      status: 'cancelled'
    },
    {
      id: 112,
      patientName: 'فترة متاحة للحجز',
      dayKey: 'thursday',
      dateStr: getCurrentWeekDate('thursday'),
      startTime: '10:00',
      endTime: '11:00',
      sessionType: 'online',
      status: 'available'
    },
    {
      id: 113,
      patientName: 'ليلى حسام',
      patientAge: 13,
      patientPhone: '01099001122',
      dayKey: 'thursday',
      dateStr: getCurrentWeekDate('thursday'),
      startTime: '18:00',
      endTime: '19:00',
      sessionType: 'online',
      status: 'booked',
      notes: 'جلسة تنمية مهارات التركيز'
    }
  ]);

  private nextPeriodId = 20;
  private nextAppointmentId = 200;

  // Base calendar: week 0 = the Saturday of the current real week
  private readonly getTodaySaturday = (): Date => getWeekStartSaturday();

  constructor(private router: Router) {}

  ngOnInit(): void {
    const activeSection = this.router.getCurrentNavigation()?.extras.state?.['activeSection'];
    if (activeSection === 'calendar' || activeSection === 'sessions') {
      this.activeSection.set(activeSection);
    }
    this.loadPersistedData();
    this.activateMaturedSchedule();
  }

  // Computed: Selected day label
  readonly selectedDayLabel = computed(() =>
    this.dayOptions.find((day) => day.key === this.selectedDay())?.label ?? ''
  );

  // Computed: Duration label for working period modal
  readonly durationLabel = computed(() => {
    const duration = this.minutesFromTime(this.endTime()) - this.minutesFromTime(this.startTime());
    if (duration <= 0) {
      return 'حدد وقت نهاية بعد وقت البداية';
    }

    const hours = Math.floor(duration / 60);
    const minutes = duration % 60;
    const parts: string[] = [];

    if (hours > 0) {
      parts.push(`${hours} ${hours === 1 ? 'ساعة' : 'ساعات'}`);
    }
    if (minutes > 0) {
      parts.push(`${minutes} دقيقة`);
    }

    return `${parts.join(' و ')} متواصلة`;
  });

  // Computed: Total configured periods across all days
  readonly totalPeriods = computed(() =>
    this.workDays().reduce((total, day) => total + day.periods.length, 0)
  );

  // Computed: Week Start Date based on offset from real today's Saturday
  readonly weekStartDate = computed(() => {
    const d = this.getTodaySaturday();
    d.setDate(d.getDate() + this.weekOffset() * 7);
    return d;
  });

  // Computed: Week Range text (e.g. "11 - 17 نوفمبر 2024")
  readonly weekRange = computed(() => {
    const start = this.weekStartDate();
    const end = new Date(start);
    end.setDate(start.getDate() + 6);

    const startDay = start.getDate();
    const endDay = end.getDate();
    const monthFormatter = new Intl.DateTimeFormat('ar-EG', { month: 'long' });
    const yearFormatter = new Intl.DateTimeFormat('ar-EG', { year: 'numeric' });

    const monthStr = monthFormatter.format(start);
    const yearStr = yearFormatter.format(start);

    return `${startDay} - ${endDay} ${monthStr} ${yearStr}`;
  });

  // Computed: Next Week Range text for Copy Schedule modal
  readonly nextWeekRange = computed(() => {
    const start = this.getTodaySaturday();
    start.setDate(start.getDate() + 7);
    const end = new Date(start);
    end.setDate(start.getDate() + 6);

    const startDay = start.getDate();
    const endDay = end.getDate();
    const monthFormatter = new Intl.DateTimeFormat('ar-EG', { month: 'long' });
    const yearFormatter = new Intl.DateTimeFormat('ar-EG', { year: 'numeric' });

    return `${startDay} - ${endDay} ${monthFormatter.format(start)} ${yearFormatter.format(start)}`;
  });

  // Computed: 7 Calendar Day models with date calculation and mapped appointments
  readonly calendarDays = computed<CalendarDayView[]>(() => {
    const start = this.weekStartDate();
    const allAppointments = this.appointments();
    const selectedDayKey = this.selectedCalendarDay();

    // Check against real today date
    const realToday = new Date();

    return this.dayOptions.map((opt, index) => {
      const curDate = new Date(start);
      curDate.setDate(start.getDate() + index);

      const dayNum = curDate.getDate();
      const monthNum = curDate.getMonth();
      const yearNum = curDate.getFullYear();
      const fullDateStr = `${yearNum}-${String(monthNum + 1).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;

      const isToday = this.isSameDate(curDate, realToday);

      const activeSchedule = this.scheduleForDate(fullDateStr);
      const dayWork = activeSchedule.find((d) => d.key === opt.key);
      const dayAppointments = allAppointments.filter(
        (apt) => apt.dateStr === fullDateStr
      ).sort((a, b) => this.minutesFromTime(a.startTime) - this.minutesFromTime(b.startTime));

      const bookedCount = dayAppointments.filter((a) =>
        ['booked', 'confirmed', 'in_progress'].includes(a.status)
      ).length;
      const availableCount = dayAppointments.filter((a) => a.status === 'available').length;
      const completedCount = dayAppointments.filter((a) => a.status === 'completed').length;
      const cancelledCount = dayAppointments.filter((a) => a.status === 'cancelled').length;

      return {
        key: opt.key,
        label: opt.label,
        date: dayNum,
        month: monthNum + 1,
        year: yearNum,
        fullDateStr,
        isToday,
        active: opt.key === selectedDayKey,
        appointments: dayAppointments,
        workPeriods: dayWork?.periods ?? [],
        totalSlots: dayAppointments.length,
        bookedSlots: bookedCount,
        availableSlots: availableCount,
        completedSlots: completedCount,
        cancelledSlots: cancelledCount
      };
    });
  });

  // Computed: Visible days in weekly vs daily view
  readonly visibleCalendarDays = computed(() => {
    const days = this.calendarDays();
    return this.viewMode() === 'daily'
      ? days.filter((day) => day.key === this.selectedCalendarDay())
      : days;
  });

  readonly selectedDateLabel = computed(() => {
    const day = this.visibleCalendarDays()[0];
    if (!day) return '';
    return new Intl.DateTimeFormat('ar-EG', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric'
    }).format(new Date(day.year, day.month - 1, day.date));
  });

  // Computed: Weekly Appointment & Availability Counters
  readonly weeklyCounters = computed(() => {
    const days = this.calendarDays();
    let booked = 0;
    let available = 0;
    let completed = 0;
    let cancelled = 0;

    for (const d of days) {
      booked += d.bookedSlots;
      available += d.availableSlots;
      completed += d.completedSlots;
      cancelled += d.cancelledSlots;
    }

    return { booked, available, completed, cancelled, total: booked + available + completed + cancelled };
  });

  // Navigation Methods
  changeWeek(offset: number): void {
    this.weekOffset.update((current) => current + offset);
  }

  navigateCalendar(offset: number): void {
    if (this.viewMode() === 'weekly') {
      this.changeWeek(offset);
      return;
    }

    const selectedIndex = this.dayOptions.findIndex((day) => day.key === this.selectedCalendarDay());
    const nextIndex = selectedIndex + offset;
    if (nextIndex < 0) {
      this.changeWeek(-1);
      this.selectedCalendarDay.set('friday');
    } else if (nextIndex > 6) {
      this.changeWeek(1);
      this.selectedCalendarDay.set('saturday');
    } else {
      this.selectedCalendarDay.set(this.dayOptions[nextIndex].key);
    }
  }

  goToToday(): void {
    this.weekOffset.set(0);
    // Select today's day key
    const dayKeys: DayKey[] = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
    const todayKey = dayKeys[new Date().getDay()];
    this.selectedCalendarDay.set(todayKey);
  }

  selectCalendarDay(dayKey: DayKey): void {
    this.selectedCalendarDay.set(dayKey);
  }

  setSection(section: DashboardSection): void {
    this.activeSection.set(section);
    this.updateNotice.set('');
  }

  showUnavailableSection(sectionName: string): void {
    this.updateNotice.set(`صفحة «${sectionName}» قيد التطوير حالياً.`);
  }

  readonly filteredSessions = computed(() => {
    const tab = this.sessionsTab();
    const filter = this.reportFilter();
    const list = this.appointments().filter((apt) => apt.status !== 'available');

    if (tab === 'upcoming') {
      return list.filter((apt) =>
        ['booked', 'confirmed', 'in_progress'].includes(apt.status)
      );
    }
    if (tab === 'cancelled') {
      return list.filter((apt) => apt.status === 'cancelled');
    }

    const completed = list.filter((apt) => apt.status === 'completed');
    if (filter === 'completed') {
      return completed.filter((apt) => apt.reportStatus === 'completed');
    }
    if (filter === 'incomplete') {
      return completed.filter((apt) => apt.reportStatus !== 'completed');
    }
    return completed;
  });

  // Dialog Controls
  openManageDialog(): void {
    this.activateMaturedSchedule();
    this.dialogView.set('manage');
    this.formError.set('');
  }

  closeDialog(): void {
    this.dialogView.set(null);
    this.formError.set('');
    this.appointmentFormError.set('');
    this.editingPeriodId.set(null);
    this.editingAppointmentId.set(null);
    this.deletePeriodTarget.set(null);
    this.bookedPeriodAction.set(null);
  }

  // Working Period Operations
  openAddPeriod(day: DayKey = 'thursday'): void {
    this.activateMaturedSchedule();
    this.selectedDay.set(day);
    this.startTime.set('16:00');
    this.endTime.set('20:00');
    this.editingPeriodId.set(null);
    this.formError.set('');
    this.updateNotice.set('');
    this.dialogView.set('add-period');
  }

  openEditPeriod(day: DayKey, period: WorkPeriod, bypassAlert = false): void {
    this.activateMaturedSchedule();
    const bookedCount = this.getBookedCountForPeriod(day, period);
    if (!bypassAlert && bookedCount > 0) {
      this.bookedPeriodAction.set({ mode: 'edit', day, period, bookedCount });
      this.dialogView.set('booked-period-alert');
      return;
    }
    this.selectedDay.set(day);
    this.startTime.set(period.startTime);
    this.endTime.set(period.endTime);
    this.editingPeriodId.set(period.id);
    this.formError.set('');
    this.updateNotice.set('');
    this.dialogView.set('add-period');
  }

  selectDayOption(day: DayOption): void {
    if (!day.unavailable) {
      this.selectedDay.set(day.key);
      this.formError.set('');
    }
  }

  onStartTimeInput(event: Event): void {
    this.startTime.set((event.target as HTMLInputElement).value);
    this.formError.set('');
  }

  onEndTimeInput(event: Event): void {
    this.endTime.set((event.target as HTMLInputElement).value);
    this.formError.set('');
  }

  savePeriod(event: Event): void {
    event.preventDefault();
    const start = this.minutesFromTime(this.startTime());
    const end = this.minutesFromTime(this.endTime());

    if (start < 0 || end < 0 || start >= end) {
      this.formError.set('تأكد من إدخال وقت نهاية بعد وقت البداية.');
      return;
    }

    const day = this.workDays().find((item) => item.key === this.selectedDay());
    const overlaps = day?.periods.some(
      (period) =>
        period.id !== this.editingPeriodId() &&
        start < this.minutesFromTime(period.endTime) &&
        end > this.minutesFromTime(period.startTime)
    );

    if (overlaps) {
      this.formError.set('هذه الفترة تتداخل مع فترة عمل أخرى في اليوم نفسه.');
      return;
    }

    const editingId = this.editingPeriodId();
    const existingPeriod = editingId !== null ? day?.periods.find((period) => period.id === editingId) : undefined;
    const editedPeriodHasBookings = existingPeriod
      ? this.getBookedCountForPeriod(this.selectedDay(), existingPeriod) > 0
      : false;

    if (editingId === null) {
      const newPeriod: WorkPeriod = {
        id: this.nextPeriodId++,
        startTime: this.startTime(),
        endTime: this.endTime(),
        status: 'available',
        bookedCount: 0
      };

      this.workDays.update((days) =>
        days.map((item) =>
          item.key === this.selectedDay()
            ? { ...item, periods: [...item.periods, newPeriod] }
            : item
        )
      );
      this.updateNotice.set('تم حفظ الفترة كمسودة على هذا الجهاز؛ لن تُطبق إلا بعد تأكيد تغييرات الأسبوع القادم.');
    } else {
      this.workDays.update((days) =>
        days.map((item) =>
          item.key === this.selectedDay()
            ? {
                ...item,
                periods: item.periods.map((p) =>
                  p.id === editingId
                    ? { ...p, startTime: this.startTime(), endTime: this.endTime() }
                    : p
                )
              }
            : item
        )
      );
      if (editedPeriodHasBookings) {
        const effectiveDate = this.getNextWeekStartDate();
        this.scheduledWorkDays.set(this.cloneWorkDays(this.workDays()));
        this.scheduleEffectiveDate.set(effectiveDate);
        this.updateNotice.set('سيستمر الجدول الحالي هذا الأسبوع ويُطبق تعديلك تلقائياً بدءاً من الأسبوع القادم.');
      } else {
        this.updateNotice.set('تم حفظ التعديل كمسودة على هذا الجهاز؛ لن يُطبق إلا بعد تأكيد تغييرات الأسبوع القادم.');
      }
    }

    this.editingPeriodId.set(null);
    this.formError.set('');
    this.savePersistedData();
    this.dialogView.set('manage');
  }

  deletePeriod(day: DayKey, period: WorkPeriod, deferBookedToNextWeek = false): void {
    // Check if period has booked appointments
    const dayAppointments = this.appointments().filter(
      (appointment) =>
        appointment.dayKey === day &&
        ['booked', 'confirmed'].includes(appointment.status)
    );
    const pStart = this.minutesFromTime(period.startTime);
    const pEnd = this.minutesFromTime(period.endTime);

    const hasBooked = dayAppointments.some((a) => {
      const aStart = this.minutesFromTime(a.startTime);
      const aEnd = this.minutesFromTime(a.endTime);
      return aStart < pEnd && aEnd > pStart;
    });

    if (hasBooked && !deferBookedToNextWeek) {
      this.formError.set('لا يمكن حذف فترة عمل مرتبطة بمواعيد محجوزة بالفعل للمرضى.');
      return;
    }

    this.workDays.update((days) =>
      days.map((item) =>
        item.key === day
          ? { ...item, periods: item.periods.filter((p) => p.id !== period.id) }
          : item
      )
    );
    if (hasBooked && deferBookedToNextWeek) {
      const effectiveDate = this.getNextWeekStartDate();
      this.scheduledWorkDays.set(this.cloneWorkDays(this.workDays()));
      this.scheduleEffectiveDate.set(effectiveDate);
      this.updateNotice.set('سيستمر الجدول الحالي هذا الأسبوع ويُطبق الحذف بدءاً من الأسبوع القادم.');
    } else {
      this.updateNotice.set('تم حذف الفترة من المسودة المحفوظة محلياً؛ لن يُطبق التعديل إلا بعد تأكيد جدول الأسبوع القادم.');
    }
    this.formError.set('');
    this.savePersistedData();
  }

  requestDeletePeriod(day: DayKey, period: WorkPeriod): void {
    const bookedCount = this.getBookedCountForPeriod(day, period);
    if (bookedCount > 0) {
      this.bookedPeriodAction.set({ mode: 'delete', day, period, bookedCount });
      this.formError.set('');
      this.dialogView.set('booked-period-alert');
      return;
    }
    this.deletePeriodTarget.set({ day, period });
    this.formError.set('');
    this.dialogView.set('delete-period-confirmation');
  }

  proceedBookedPeriodAction(): void {
    const action = this.bookedPeriodAction();
    if (!action) return;
    this.bookedPeriodAction.set(null);
    if (action.mode === 'edit') {
      this.openEditPeriod(action.day, action.period, true);
      return;
    }
    this.deletePeriod(action.day, action.period, true);
    this.dialogView.set('manage');
  }

  confirmDeletePeriod(): void {
    const target = this.deletePeriodTarget();
    if (!target) {
      this.formError.set('تعذر تحديد فترة العمل المطلوب حذفها.');
      return;
    }
    this.deletePeriod(target.day, target.period);
    this.deletePeriodTarget.set(null);
    this.dialogView.set('manage');
  }

  // Copy Schedule to Next Week (Modal 4)
  openApplyScheduleDialog(): void {
    this.dialogView.set('apply-schedule');
  }

  confirmApplySchedule(): void {
    const effectiveDate = this.getNextWeekStartDate();
    this.scheduledWorkDays.set(this.cloneWorkDays(this.workDays()));
    this.scheduleEffectiveDate.set(effectiveDate);
    this.updateNotice.set(
      `تم حفظ تأكيد الجدول على هذا الجهاز. سيبدأ تطبيق التعديلات من الأسبوع القادم (${this.formatDate(effectiveDate)}). لا يتوفر اتصال بالخادم حالياً.`
    );
    this.savePersistedData();
    this.closeDialog();
  }

  // Appointment Management Operations (Create, Edit, Delete)
  openAddAppointment(dayKey?: DayKey, dateStr?: string, defaultStatus: CalendarStatus = 'available'): void {
    const selectedDay = dayKey ?? (this.viewMode() === 'daily' ? this.selectedCalendarDay() : 'saturday');
    const selectedDate = dateStr ?? this.calendarDays().find((day) => day.key === selectedDay)?.fullDateStr ?? '';
    this.appointmentPatientName.set(defaultStatus === 'available' ? 'فترة متاحة للحجز' : '');
    this.appointmentPatientPhone.set('');
    this.appointmentDayKey.set(selectedDay);
    this.appointmentDateStr.set(selectedDate);
    this.appointmentStartTime.set('10:00');
    this.appointmentEndTime.set('11:00');
    this.appointmentSessionType.set('online');
    this.appointmentStatus.set(defaultStatus);
    this.appointmentNotes.set('');
    this.editingAppointmentId.set(null);
    this.appointmentFormError.set('');
    this.dialogView.set('appointment');
  }

  openEditAppointment(appointment: Appointment): void {
    this.selectedAppointmentId.set(appointment.id);
    this.sessionActionNotice.set('');
    this.appointmentPatientName.set(appointment.patientName);
    this.appointmentPatientPhone.set(appointment.patientPhone ?? '');
    this.appointmentDayKey.set(appointment.dayKey);
    this.appointmentDateStr.set(appointment.dateStr);
    this.appointmentStartTime.set(appointment.startTime);
    this.appointmentEndTime.set(appointment.endTime);
    this.appointmentSessionType.set(appointment.sessionType);
    this.appointmentStatus.set(appointment.status);
    this.appointmentNotes.set(appointment.notes ?? '');
    this.editingAppointmentId.set(appointment.id);
    this.appointmentFormError.set('');
    this.dialogView.set('appointment');
  }

  openSessionDetails(appointment: Appointment): void {
    this.selectedAppointmentId.set(appointment.id);
    this.sessionActionNotice.set('');
    this.dialogView.set('session-details');
  }

  openCancellationConfirmation(): void {
    const appointment = this.selectedAppointment();
    if (!appointment || !['booked', 'confirmed'].includes(appointment.status)) {
      this.cancellationError.set('لا يمكن إلغاء هذه الجلسة حسب حالتها الحالية.');
      return;
    }
    this.cancellationError.set('');
    this.dialogView.set('cancel-confirmation');
  }

  confirmAppointment(id: number): void {
    const appointment = this.appointments().find((item) => item.id === id);
    if (!appointment || appointment.status !== 'booked') {
      this.sessionActionNotice.set('لا يمكن تأكيد هذه الجلسة حسب حالتها الحالية.');
      return;
    }
    this.appointments.update((items) =>
      items.map((item) => item.id === id ? { ...item, status: 'confirmed' } : item)
    );
    this.sessionActionNotice.set(
      this.savePersistedData()
        ? 'تم تأكيد الجلسة على هذا الجهاز فقط؛ لا يتوفر اتصال بالخادم.'
        : this.updateNotice()
    );
  }

  startSession(id: number): void {
    const appointment = this.appointments().find((item) => item.id === id);
    if (!appointment || !['booked', 'confirmed'].includes(appointment.status)) {
      this.sessionActionNotice.set('لا يمكن بدء هذه الجلسة حسب حالتها الحالية.');
      return;
    }

    const previousAppointments = this.appointments();
    this.appointments.update((items) =>
      items.map((item) => item.id === id ? { ...item, status: 'in_progress' } : item)
    );
    if (!this.savePersistedData()) {
      this.appointments.set(previousAppointments);
      this.sessionActionNotice.set(this.updateNotice());
      return;
    }

    const startedAppointment = this.appointments().find((item) => item.id === id);
    if (startedAppointment) {
      void this.router.navigate(['/session', id], { state: { appointment: startedAppointment } }).then(
        (navigated) => {
          if (!navigated) {
            this.sessionActionNotice.set('تعذر فتح واجهة الجلسة. يمكنك المحاولة مرة أخرى.');
          }
        },
        () => this.sessionActionNotice.set('تعذر فتح واجهة الجلسة. يمكنك المحاولة مرة أخرى.')
      );
    }
  }

  openPatientCase(appointment: Appointment): void {
    void this.router.navigate(['/patient-case', appointment.id], { state: { appointment } }).then(
      (navigated) => {
        if (!navigated) {
          this.sessionActionNotice.set('تعذر فتح ملف الحالة. يمكنك المحاولة مرة أخرى.');
        }
      },
      () => this.sessionActionNotice.set('تعذر فتح ملف الحالة. يمكنك المحاولة مرة أخرى.')
    );
  }

  finishSession(id: number): void {
    const appointment = this.appointments().find((item) => item.id === id);
    if (!appointment || appointment.status !== 'in_progress') {
      this.sessionActionNotice.set('لا يمكن إنهاء هذه الجلسة حسب حالتها الحالية.');
      return;
    }

    this.appointments.update((items) =>
      items.map((item) =>
        item.id === id
          ? { ...item, status: 'completed', reportStatus: item.reportStatus ?? 'pending' }
          : item
      )
    );
    this.sessionActionNotice.set(
      this.savePersistedData()
        ? 'تم إنهاء الجلسة على هذا الجهاز فقط؛ يمكنك الآن كتابة التقرير.'
        : this.updateNotice()
    );
  }

  openReportEditor(targetAppointment?: Appointment): void {
    if (targetAppointment) {
      this.selectedAppointmentId.set(targetAppointment.id);
    }
    const appointment = this.selectedAppointment();
    if (!appointment || appointment.status !== 'completed' || appointment.reportStatus === 'completed') {
      this.sessionActionNotice.set('لا يمكن إنشاء تقرير لهذه الجلسة أو أن التقرير مكتمل بالفعل.');
      return;
    }
    const parts = (appointment.reportText ?? '').split('\n\n--- الأسرة / الأهل ---\n');
    this.reportDraft.set(parts[0] ?? '');
    this.reportFamilyDraft.set(parts[1] ?? '');
    this.sessionActionNotice.set('');
    this.dialogView.set('report-editor');
  }

  applyReportFormat(section: 'child' | 'family', action: 'bold' | 'list' | 'align'): void {
    if (action === 'align') {
      this.reportTextDir.update((dir) => (dir === 'rtl' ? 'ltr' : 'rtl'));
      return;
    }
    if (action === 'bold') {
      if (section === 'child') {
        this.reportChildBold.update((v) => !v);
      } else {
        this.reportFamilyBold.update((v) => !v);
      }
      return;
    }
    const target = section === 'child' ? this.reportDraft : this.reportFamilyDraft;
    const current = target();
    target.set(current ? `${current}\n• ` : '• ');
  }

  private buildCombinedReportText(): string {
    const child = this.reportDraft().trim();
    const family = this.reportFamilyDraft().trim();
    if (child && family) {
      return `${child}\n\n--- الأسرة / الأهل ---\n${family}`;
    }
    return child || family;
  }

  saveReportDraft(): void {
    const appointment = this.selectedAppointment();
    const reportText = this.buildCombinedReportText();
    if (!appointment || appointment.status !== 'completed' || appointment.reportStatus === 'completed') {
      return;
    }
    if (!reportText) {
      this.sessionActionNotice.set('يرجى كتابة محتوى التقرير قبل الحفظ كمسودة.');
      return;
    }
    this.appointments.update((items) =>
      items.map((item) =>
        item.id === appointment.id
          ? { ...item, reportStatus: 'draft', reportText }
          : item
      )
    );
    this.updateNotice.set('تم حفظ التقرير كمسودة خلال الجلسة الحالية.');
    this.closeDialog();
  }

  saveReport(event: Event): void {
    event.preventDefault();
    const appointment = this.selectedAppointment();
    const reportText = this.buildCombinedReportText();
    if (!appointment || appointment.status !== 'completed' || appointment.reportStatus === 'completed') {
      this.sessionActionNotice.set('لا يمكن حفظ تقرير لهذه الجلسة حسب حالتها الحالية.');
      return;
    }
    if (!reportText) {
      this.sessionActionNotice.set('يرجى كتابة محتوى التقرير قبل الحفظ.');
      return;
    }
    this.appointments.update((items) =>
      items.map((item) =>
        item.id === appointment.id
          ? { ...item, reportStatus: 'completed', reportText }
          : item
      )
    );
    if (this.savePersistedData()) {
      this.updateNotice.set('تم إكمال التقرير لهذه الجلسة. سيظل متاحاً حتى إغلاق الصفحة؛ لا يتوفر حالياً حفظ آمن عبر النظام.');
    }
    this.dialogView.set('report-view');
  }

  openReportView(targetAppointment?: Appointment): void {
    if (targetAppointment) {
      this.selectedAppointmentId.set(targetAppointment.id);
    }
    const appointment = this.selectedAppointment();
    if (!appointment || appointment.reportStatus !== 'completed' || !appointment.reportText) {
      this.sessionActionNotice.set('لا يوجد تقرير مكتمل لعرضه.');
      return;
    }
    this.sessionActionNotice.set('');
    this.dialogView.set('report-view');
  }

  isReportPending(appointment: Appointment): boolean {
    return appointment.status === 'completed' && appointment.reportStatus !== 'completed';
  }

  sessionDuration(appointment: Appointment): string {
    const minutes = this.minutesFromTime(appointment.endTime) - this.minutesFromTime(appointment.startTime);
    return minutes > 0 ? `${minutes} دقيقة` : 'غير محددة';
  }

  formattedSessionDate(appointment: Appointment): string {
    const date = this.parseDate(appointment.dateStr);
    return date
      ? new Intl.DateTimeFormat('ar-EG', {
          weekday: 'long',
          day: 'numeric',
          month: 'long',
          year: 'numeric'
        }).format(date)
      : 'تاريخ غير صالح';
  }

  onAppointmentDayChange(event: Event): void {
    const dayKey = (event.target as HTMLSelectElement).value as DayKey;
    this.appointmentDayKey.set(dayKey);
    const day = this.calendarDays().find((item) => item.key === dayKey);
    if (day) {
      this.appointmentDateStr.set(day.fullDateStr);
    }
  }

  saveAppointment(event: Event): void {
    event.preventDefault();
    const name = this.appointmentPatientName().trim();
    const start = this.minutesFromTime(this.appointmentStartTime());
    const end = this.minutesFromTime(this.appointmentEndTime());
    const dayKey = this.appointmentDayKey();
    const dateStr = this.appointmentDateStr();

    if (!name) {
      this.appointmentFormError.set('يرجى كتابة اسم المريض أو وصف الموعد.');
      return;
    }

    if (start < 0 || end < 0 || start >= end) {
      this.appointmentFormError.set('تأكد من اختيار وقت نهاية بعد وقت البداية.');
      return;
    }

    const appointmentDate = this.parseDate(dateStr);
    if (!appointmentDate || appointmentDate.getDay() !== JS_DAY_INDEX[dayKey]) {
      this.appointmentFormError.set('يرجى اختيار تاريخ صالح يطابق اليوم المحدد.');
      return;
    }

    const workDay = this.scheduleForDate(dateStr).find((day) => day.key === dayKey);
    const isWithinWorkingHours = workDay?.periods.some(
      (p) => start >= this.minutesFromTime(p.startTime) && end <= this.minutesFromTime(p.endTime)
    );

    if (!isWithinWorkingHours) {
      this.appointmentFormError.set('تنبيه: هذا التوقيت يقع خارج فترات العمل المحددة لهذا اليوم.');
      return;
    }

    // Overlap validation with existing appointments on the same day/date
    const editingId = this.editingAppointmentId();
    const dayAppointments = this.appointments().filter(
      (a) => a.id !== editingId && a.dateStr === dateStr
    );

    const hasConflict = dayAppointments.some(
      (a) => a.status !== 'cancelled' &&
             start < this.minutesFromTime(a.endTime) &&
             end > this.minutesFromTime(a.startTime)
    );

    if (hasConflict) {
      this.appointmentFormError.set('يوجد موعد آخر محجوز بالفعل في هذا التوقيت.');
      return;
    }

    if (editingId === null) {
      const newApt: Appointment = {
        id: this.nextAppointmentId++,
        patientName: name,
        patientPhone: this.appointmentPatientPhone().trim(),
        dayKey,
        dateStr,
        startTime: this.appointmentStartTime(),
        endTime: this.appointmentEndTime(),
        sessionType: this.appointmentSessionType(),
        status: this.appointmentStatus(),
        notes: this.appointmentNotes().trim()
      };

      this.appointments.update((list) => [...list, newApt]);
    } else {
      this.appointments.update((list) =>
        list.map((a) =>
          a.id === editingId
            ? {
                ...a,
                patientName: name,
                patientPhone: this.appointmentPatientPhone().trim(),
                dayKey,
                dateStr: this.appointmentDateStr() || a.dateStr,
                startTime: this.appointmentStartTime(),
                endTime: this.appointmentEndTime(),
                sessionType: this.appointmentSessionType(),
                status: this.appointmentStatus(),
                notes: this.appointmentNotes().trim()
              }
            : a
        )
      );
    }

    this.updateNotice.set('تم تحديث الموعد على هذا الجهاز فقط؛ لا يتوفر اتصال بالخادم.');
    this.savePersistedData();
    this.closeDialog();
  }

  deleteAppointment(id: number): boolean {
    const appointment = this.appointments().find((item) => item.id === id);
    if (appointment?.status === 'in_progress') {
      this.updateNotice.set('لا يمكن حذف جلسة جارية.');
      return false;
    }
    this.appointments.update((list) => list.filter((a) => a.id !== id));
    const saved = this.savePersistedData();
    this.closeDialog();
    return saved;
  }

  cancelAppointment(id: number): void {
    const appointment = this.appointments().find((item) => item.id === id);
    if (!appointment) {
      this.cancellationError.set('تعذر العثور على الجلسة.');
      return;
    }
    if (appointment.status === 'completed') {
      this.cancellationError.set('لا يمكن إلغاء جلسة مكتملة.');
      this.updateNotice.set('لا يمكن إلغاء جلسة مكتملة.');
      return;
    }
    if (!['booked', 'confirmed'].includes(appointment.status)) {
      this.cancellationError.set('لا يمكن إلغاء جلسة جارية أو ملغاة.');
      return;
    }
    const previousAppointments = this.appointments();
    this.appointments.update((list) =>
      list.map((a) => (a.id === id ? { ...a, status: 'cancelled' } : a))
    );
    if (!this.savePersistedData()) {
      this.appointments.set(previousAppointments);
      this.cancellationError.set(this.updateNotice());
      return;
    }
    this.updateNotice.set('تم إلغاء الجلسة وتحديث التقويم على هذا الجهاز.');
    this.closeDialog();
  }

  requestDeleteAppointment(): void {
    const appointment = this.selectedAppointment();
    if (!appointment || appointment.status === 'completed' || appointment.status === 'in_progress') {
      this.appointmentFormError.set(
        appointment?.status === 'in_progress' ? 'لا يمكن حذف جلسة جارية.' : 'لا يمكن حذف جلسة مكتملة.'
      );
      return;
    }
    this.dialogView.set('delete-appointment-confirmation');
  }

  confirmDeleteAppointment(): void {
    const appointment = this.selectedAppointment();
    if (!appointment || appointment.status === 'completed' || appointment.status === 'in_progress') {
      this.updateNotice.set(
        appointment?.status === 'in_progress' ? 'لا يمكن حذف جلسة جارية.' : 'لا يمكن حذف جلسة مكتملة.'
      );
      return;
    }
    if (this.deleteAppointment(appointment.id)) {
      this.updateNotice.set('تم حذف الموعد من البيانات المحفوظة على هذا الجهاز.');
    }
  }

  // Profile completion redirection (Criterion #7)
  navigateToIncompleteStep(stepNumber: number): void {
    this.router.navigate(['/specialist-register'], {
      queryParams: { step: stepNumber }
    });
  }

  // Helpers
  formatTime(time: string): string {
    const [hourText, minute] = time.split(':');
    const hour = Number(hourText);
    const period = hour >= 12 ? 'م' : 'ص';
    const formattedHour = hour % 12 || 12;
    return `${String(formattedHour).padStart(2, '0')}:${minute} ${period}`;
  }

  formatTimeEn(time: string): string {
    const [hourText, minute] = time.split(':');
    const hour = Number(hourText);
    return `${String(hour % 12 || 12).padStart(2, '0')}:${minute} ${hour >= 12 ? 'PM' : 'AM'}`;
  }

  calculateDurationHours(startTime: string, endTime: string): string {
    const diff = this.minutesFromTime(endTime) - this.minutesFromTime(startTime);
    if (diff <= 0) return '0 ساعة';
    const hours = diff / 60;
    return hours === 1 ? 'ساعة واحدة' : hours === 2 ? 'ساعتان' : `${hours} ساعات عمل`;
  }

  calculateDayTotalHours(day: WorkDay): string {
    const totalMinutes = day.periods.reduce((acc, p) => {
      const diff = this.minutesFromTime(p.endTime) - this.minutesFromTime(p.startTime);
      return acc + (diff > 0 ? diff : 0);
    }, 0);

    const hours = Math.round(totalMinutes / 60);
    return `${hours} ساعات عمل`;
  }

  isDayActive(day: WorkDay): boolean {
    return day.periods.length > 0 && day.periods.some((period) => period.status === 'available');
  }

  getStatusClass(status: CalendarStatus): string {
    switch (status) {
      case 'available':
        return 'slot-available';
      case 'booked':
        return 'slot-booked';
      case 'confirmed':
        return 'slot-confirmed';
      case 'in_progress':
        return 'slot-confirmed';
      case 'completed':
        return 'slot-completed';
      case 'cancelled':
        return 'slot-cancelled';
    }
  }

  getStatusLabel(status: CalendarStatus): string {
    switch (status) {
      case 'available':
        return 'متاح للحجز';
      case 'booked':
        return 'محجوز';
      case 'confirmed':
        return 'مؤكد';
      case 'in_progress':
        return 'الجلسة جارية';
      case 'completed':
        return 'تمت';
      case 'cancelled':
        return 'مغلق';
    }
  }

  getBookedCountForPeriod(dayKey: DayKey, period: WorkPeriod): number {
    const dateStr = this.calendarDays().find((day) => day.key === dayKey)?.fullDateStr;
    if (!dateStr) return 0;
    const periodStart = this.minutesFromTime(period.startTime);
    const periodEnd = this.minutesFromTime(period.endTime);
    return this.appointments().filter((appointment) => {
      if (
        appointment.dateStr !== dateStr ||
        !['booked', 'confirmed', 'in_progress'].includes(appointment.status)
      ) {
        return false;
      }
      return this.minutesFromTime(appointment.startTime) < periodEnd &&
        this.minutesFromTime(appointment.endTime) > periodStart;
    }).length;
  }

  periodStatusLabel(period: WorkPeriod, dayKey?: DayKey): string {
    if (period.status === 'closed') {
      return 'مغلقة بالكامل';
    }

    const booked = dayKey ? this.getBookedCountForPeriod(dayKey, period) : period.bookedCount ?? 0;
    if (booked === 0) {
      return 'متاح للحجز';
    }
    if (booked === 1) {
      return 'جلسة واحدة محجوزة';
    }
    if (booked === 2) {
      return 'جلستان محجوزتان';
    }
    return `${booked} جلسات محجوزة`;
  }

  getDayLabel(dayKey: DayKey): string {
    return this.dayOptions.find((day) => day.key === dayKey)?.label ?? '';
  }

  hasDailyEntries(day: CalendarDayView): boolean {
    return day.appointments.length > 0 || day.workPeriods.some((period) => period.status === 'closed');
  }

  getDailyStatusIcon(status: CalendarStatus): string {
    switch (status) {
      case 'completed':
        return 'check_circle';
      case 'booked':
        return 'calendar_month';
      case 'confirmed':
        return 'event_available';
      case 'in_progress':
        return 'videocam';
      case 'available':
        return 'event_available';
      case 'cancelled':
        return 'lock';
    }
  }

  private minutesFromTime(time: string): number {
    if (!/^\d{2}:\d{2}$/.test(time)) {
      return -1;
    }
    const [hours, minutes] = time.split(':').map(Number);
    return hours < 24 && minutes < 60 ? hours * 60 + minutes : -1;
  }

  private parseDate(dateStr: string): Date | null {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return null;
    const [year, month, day] = dateStr.split('-').map(Number);
    const date = new Date(year, month - 1, day);
    return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day
      ? date
      : null;
  }

  private scheduleForDate(dateStr: string): WorkDay[] {
    const effectiveDate = this.scheduleEffectiveDate();
    return effectiveDate && dateStr >= effectiveDate
      ? this.scheduledWorkDays() ?? this.activeWorkDays()
      : this.activeWorkDays();
  }

  private cloneWorkDays(days: WorkDay[]): WorkDay[] {
    return days.map((day) => ({
      ...day,
      periods: day.periods.map((period) => ({ ...period }))
    }));
  }

  private getNextWeekStartDate(): string {
    const nextWeek = this.getTodaySaturday();
    nextWeek.setDate(nextWeek.getDate() + 7);
    return `${nextWeek.getFullYear()}-${String(nextWeek.getMonth() + 1).padStart(2, '0')}-${String(nextWeek.getDate()).padStart(2, '0')}`;
  }

  private formatDate(dateStr: string): string {
    const date = this.parseDate(dateStr);
    return date ? new Intl.DateTimeFormat('ar-EG', { dateStyle: 'long' }).format(date) : dateStr;
  }

  private activateMaturedSchedule(): void {
    const effectiveDate = this.scheduleEffectiveDate();
    const today = getCurrentWeekDate('saturday');
    if (effectiveDate && effectiveDate <= today) {
      this.activeWorkDays.set(
        this.cloneWorkDays(this.scheduledWorkDays() ?? this.workDays())
      );
      this.scheduledWorkDays.set(null);
      this.scheduleEffectiveDate.set('');
      this.savePersistedData();
    }
  }

  private isSameDate(d1: Date, d2: Date): boolean {
    return (
      d1.getDate() === d2.getDate() &&
      d1.getMonth() === d2.getMonth() &&
      d1.getFullYear() === d2.getFullYear()
    );
  }

  // Persistence
  private savePersistedData(): boolean {
    try {
      if (typeof localStorage === 'undefined') {
        this.updateNotice.set('التخزين المحلي غير متاح؛ لم يتم حفظ التغييرات بعد إغلاق الصفحة.');
        return false;
      }
      localStorage.setItem('adhd_specialist_work_days', JSON.stringify(this.workDays()));
      localStorage.setItem('adhd_specialist_active_work_days', JSON.stringify(this.activeWorkDays()));
      localStorage.setItem(
        'adhd_specialist_scheduled_work_days',
        JSON.stringify(this.scheduledWorkDays())
      );
      localStorage.setItem('adhd_specialist_schedule_effective_date', this.scheduleEffectiveDate());
      const appointmentsWithoutReports = this.appointments().map((appointment) => {
        const copy = { ...appointment };
        delete copy.reportStatus;
        delete copy.reportText;
        return copy;
      });
      localStorage.setItem('adhd_specialist_appointments', JSON.stringify(appointmentsWithoutReports));
      localStorage.setItem('adhd_specialist_profile', JSON.stringify(this.profileStatus()));
      return true;
    } catch {
      this.updateNotice.set('تعذر حفظ التغييرات على هذا الجهاز. تحقق من إعدادات المتصفح وأعد المحاولة.');
      return false;
    }
  }

  private loadPersistedData(): void {
    try {
      if (typeof localStorage === 'undefined') {
        this.updateNotice.set('التخزين المحلي غير متاح؛ التغييرات في هذه الجلسة مؤقتة.');
        return;
      }
      const savedDays = localStorage.getItem('adhd_specialist_work_days');
      if (savedDays) {
        const parsed = JSON.parse(savedDays) as WorkDay[];
        if (Array.isArray(parsed)) {
          this.workDays.set(parsed);
        }
      }

      const savedActiveDays = localStorage.getItem('adhd_specialist_active_work_days');
      if (savedActiveDays) {
        const parsed = JSON.parse(savedActiveDays) as WorkDay[];
        if (Array.isArray(parsed)) {
          this.activeWorkDays.set(parsed);
        }
      } else if (savedDays) {
        this.activeWorkDays.set(this.workDays());
      }

      const savedEffectiveDate = localStorage.getItem('adhd_specialist_schedule_effective_date');
      if (savedEffectiveDate && this.parseDate(savedEffectiveDate)) {
        this.scheduleEffectiveDate.set(savedEffectiveDate);
      }

      const savedScheduledDays = localStorage.getItem('adhd_specialist_scheduled_work_days');
      if (savedScheduledDays) {
        const parsed = JSON.parse(savedScheduledDays) as WorkDay[] | null;
        if (Array.isArray(parsed)) {
          this.scheduledWorkDays.set(parsed);
        }
      }

      const savedApts = localStorage.getItem('adhd_specialist_appointments');
      if (savedApts) {
        const parsed = JSON.parse(savedApts) as Appointment[];
        if (Array.isArray(parsed)) {
          this.appointments.set(parsed);
        }
      }

      const savedProfile = localStorage.getItem('adhd_specialist_profile');
      if (savedProfile) {
        const parsed = JSON.parse(savedProfile) as SpecialistProfileStatus;
        if (parsed && typeof parsed.isComplete === 'boolean') {
          this.profileStatus.set(parsed);
        }
      }
    } catch {
      this.updateNotice.set('تعذر قراءة البيانات المحفوظة محلياً. قد تحتاج إلى إعادة إدخال آخر التغييرات.');
    }
  }
}
