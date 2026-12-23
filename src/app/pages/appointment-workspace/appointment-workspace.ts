import { Component, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { SpecialistSidebarComponent } from '../../components/specialist-sidebar/specialist-sidebar';
import type { SpecialistSidebarSection } from '../../components/specialist-sidebar/specialist-sidebar';
import type { Appointment } from '../specialist-dashboard/specialist-dashboard';

type WorkspaceView = 'patient-case' | 'session';

@Component({
  selector: 'app-appointment-workspace',
  standalone: true,
  imports: [SpecialistSidebarComponent],
  templateUrl: './appointment-workspace.html',
  styleUrl: './appointment-workspace.css'
})
export class AppointmentWorkspaceComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  readonly view = this.route.snapshot.data['workspaceView'] as WorkspaceView;
  readonly appointment = signal<Appointment | null>(null);
  readonly errorMessage = signal('');
  readonly isLoading = signal(true);
  readonly patientAppointments = signal<Appointment[]>([]);
  readonly reportDialogOpen = signal(false);
  readonly reportTarget = signal<Appointment | null>(null);
  readonly reportDraft = signal('');
  readonly familyDraft = signal('');
  readonly reportReadOnly = signal(false);

  constructor() {
    this.loadAppointment();
  }

  get isSessionView(): boolean {
    return this.view === 'session';
  }

  navigateFromSidebar(section: SpecialistSidebarSection): void {
    void this.router.navigate(['/specialist-dashboard'], { state: { activeSection: section } }).then(
      (navigated) => {
        if (!navigated) this.errorMessage.set('تعذر فتح القسم المطلوب.');
      },
      () => this.errorMessage.set('تعذر فتح القسم المطلوب.')
    );
  }

  openSpecialistProfile(): void {
    void this.router.navigate(['/specialist-register'], { queryParams: { step: 1 } });
  }

  formatTime(time: string): string {
    const [hourText, minute] = time.split(':');
    const hour = Number(hourText);
    if (!Number.isInteger(hour) || hour < 0 || hour > 23 || !/^\d{2}$/.test(minute ?? '')) {
      return 'وقت غير صالح';
    }

    return `${String(hour % 12 || 12).padStart(2, '0')}:${minute} ${hour >= 12 ? 'م' : 'ص'}`;
  }

  formattedDate(dateStr: string): string {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
    if (!match) {
      return 'تاريخ غير صالح';
    }

    const [, year, month, day] = match;
    const date = new Date(Number(year), Number(month) - 1, Number(day));
    if (date.getFullYear() !== Number(year) || date.getMonth() !== Number(month) - 1 || date.getDate() !== Number(day)) {
      return 'تاريخ غير صالح';
    }

    return new Intl.DateTimeFormat('ar-EG', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric'
    }).format(date);
  }

  sessionDuration(appointment: Appointment): string {
    const startMinutes = this.minutesFromTime(appointment.startTime);
    const endMinutes = this.minutesFromTime(appointment.endTime);
    const duration = endMinutes - startMinutes;
    return duration > 0 ? `${duration} دقيقة` : 'غير محددة';
  }

  returnToDashboard(): void {
    void this.router.navigate(['/specialist-dashboard']).then(
      (navigated) => {
        if (!navigated) {
          this.errorMessage.set('تعذر العودة إلى التقويم.');
        }
      },
      () => this.errorMessage.set('تعذر العودة إلى التقويم.')
    );
  }

  finishSession(): void {
    const currentAppointment = this.appointment();
    if (!currentAppointment || currentAppointment.status !== 'in_progress') {
      this.errorMessage.set('لا يمكن إنهاء هذه الجلسة حسب حالتها الحالية.');
      return;
    }

    try {
      const savedAppointments = localStorage.getItem('adhd_specialist_appointments');
      if (!savedAppointments) {
        this.errorMessage.set('تعذر العثور على بيانات الجلسة المحفوظة.');
        return;
      }

      const parsed: unknown = JSON.parse(savedAppointments);
      if (!Array.isArray(parsed)) {
        this.errorMessage.set('تعذر قراءة بيانات الجلسات المحفوظة.');
        return;
      }

      const updatedAppointments = parsed.map((item: unknown) =>
        this.isAppointment(item) && item.id === currentAppointment.id
          ? { ...item, status: 'completed' as const }
          : item
      );
      if (!updatedAppointments.some((item: unknown) => this.isAppointment(item) && item.id === currentAppointment.id)) {
        this.errorMessage.set('تعذر العثور على الجلسة في البيانات المحفوظة.');
        return;
      }

      localStorage.setItem('adhd_specialist_appointments', JSON.stringify(updatedAppointments));
      this.appointment.set({ ...currentAppointment, status: 'completed' });
      void this.router.navigate(['/specialist-dashboard']).then(
        (navigated) => {
          if (!navigated) {
            this.errorMessage.set('تم إنهاء الجلسة، لكن تعذر العودة إلى التقويم.');
          }
        },
        () => this.errorMessage.set('تم إنهاء الجلسة، لكن تعذر العودة إلى التقويم.')
      );
    } catch {
      this.errorMessage.set('تعذر حفظ إنهاء الجلسة. تحقق من مساحة التخزين وأعد المحاولة.');
    }
  }

  statusLabel(status: Appointment['status']): string {
    const labels: Record<Appointment['status'], string> = {
      available: 'متاح',
      booked: 'محجوز',
      confirmed: 'مؤكد',
      in_progress: 'جارية',
      completed: 'مكتملة',
      cancelled: 'ملغاة'
    };
    return labels[status];
  }

  sessionHistory(): Appointment[] {
    const selected = this.appointment();
    if (!selected) return [];
    return this.patientAppointments()
      .filter((item) => item.status !== 'available' && item.patientName === selected.patientName)
      .sort((a, b) => `${b.dateStr} ${b.startTime}`.localeCompare(`${a.dateStr} ${a.startTime}`));
  }

  reportSessions(): Appointment[] {
    return this.sessionHistory().filter((item) => item.status === 'completed');
  }

  reportStatusLabel(appointment: Appointment): string {
    if (appointment.reportStatus === 'completed') return 'مكتمل';
    if (appointment.reportStatus === 'draft') return 'مسودة';
    return 'غير مكتمل';
  }

  openReportEditor(target: Appointment): void {
    if (target.status !== 'completed') return;
    const parts = (target.reportText ?? '').split('\n\n--- الأسرة / الأهل ---\n');
    this.reportTarget.set(target);
    this.reportDraft.set(parts[0] ?? '');
    this.familyDraft.set(parts[1] ?? '');
    this.reportReadOnly.set(false);
    this.reportDialogOpen.set(true);
  }

  viewReport(target: Appointment): void {
    if (target.reportStatus !== 'completed') return;
    const parts = (target.reportText ?? '').split('\n\n--- الأسرة / الأهل ---\n');
    this.reportTarget.set(target);
    this.reportDraft.set(parts[0] ?? '');
    this.familyDraft.set(parts[1] ?? '');
    this.reportReadOnly.set(true);
    this.reportDialogOpen.set(true);
  }

  closeReportDialog(): void {
    this.reportDialogOpen.set(false);
    this.reportTarget.set(null);
    this.reportReadOnly.set(false);
  }

  saveReport(completed: boolean): void {
    const target = this.reportTarget();
    const child = this.reportDraft().trim();
    const family = this.familyDraft().trim();
    if (!target || (!child && !family)) {
      this.errorMessage.set('يرجى كتابة محتوى التقرير قبل الحفظ.');
      return;
    }

    const reportText = child && family
      ? `${child}\n\n--- الأسرة / الأهل ---\n${family}`
      : child || family;

    try {
      const parsed = this.readSavedAppointments();
      const updated = parsed.map((item) =>
        item.id === target.id
          ? { ...item, reportStatus: (completed ? 'completed' : 'draft') as Appointment['reportStatus'], reportText }
          : item
      );
      localStorage.setItem('adhd_specialist_appointments', JSON.stringify(updated));
      this.patientAppointments.set(updated);

      const updatedTarget = updated.find((item) => item.id === target.id) ?? null;
      this.appointment.set(updatedTarget?.id === this.appointment()?.id ? updatedTarget : this.appointment());
      this.errorMessage.set(completed ? 'تم اعتماد التقرير بنجاح.' : 'تم حفظ التقرير كمسودة.');
      this.closeReportDialog();
    } catch {
      this.errorMessage.set('تعذر حفظ التقرير. تحقق من مساحة التخزين وأعد المحاولة.');
    }
  }

  private loadAppointment(): void {
    this.isLoading.set(true);
    const appointmentId = Number(this.route.snapshot.paramMap.get('appointmentId'));
    if (!Number.isInteger(appointmentId) || appointmentId <= 0) {
      this.errorMessage.set('رقم الموعد غير صالح.');
      this.isLoading.set(false);
      return;
    }

    const navigationAppointment: unknown =
      this.router.getCurrentNavigation()?.extras.state?.['appointment'];
    if (this.isAppointment(navigationAppointment) && navigationAppointment.id === appointmentId) {
      this.appointment.set(navigationAppointment);
      try {
        const saved = this.readSavedAppointments();
        const combined = saved.some((item) => item.id === navigationAppointment.id)
          ? saved
          : [navigationAppointment, ...saved];
        this.patientAppointments.set(combined);
      } catch {
        this.patientAppointments.set([navigationAppointment]);
      }
      this.isLoading.set(false);
      return;
    }

    try {
      const parsed = this.readSavedAppointments();
      this.patientAppointments.set(parsed);

      const foundAppointment = parsed.find(
        (item) => item.id === appointmentId
      );
      if (this.isAppointment(foundAppointment)) {
        this.appointment.set(foundAppointment);
      } else {
        this.errorMessage.set('لم يتم العثور على بيانات الموعد.');
      }
    } catch {
      this.errorMessage.set('تعذر تحميل بيانات الموعد المحفوظة.');
    }
    this.isLoading.set(false);
  }

  private readSavedAppointments(): Appointment[] {
    const saved = localStorage.getItem('adhd_specialist_appointments');
    const parsed: unknown = saved ? JSON.parse(saved) : [];
    if (!Array.isArray(parsed)) {
      throw new Error('Invalid appointment data');
    }
    return parsed.filter((item): item is Appointment => this.isAppointment(item));
  }

  private isAppointment(value: unknown): value is Appointment {
    if (typeof value !== 'object' || value === null) {
      return false;
    }

    const record = value as Record<string, unknown>;
    const statuses: readonly string[] = [
      'available',
      'booked',
      'confirmed',
      'in_progress',
      'completed',
      'cancelled'
    ];
    return typeof record['id'] === 'number'
      && typeof record['patientName'] === 'string'
      && typeof record['dateStr'] === 'string'
      && typeof record['startTime'] === 'string'
      && typeof record['endTime'] === 'string'
      && typeof record['status'] === 'string'
      && statuses.includes(record['status']);
  }

  private minutesFromTime(time: string): number {
    const match = /^(\d{2}):(\d{2})$/.exec(time);
    if (!match) {
      return -1;
    }

    const hours = Number(match[1]);
    const minutes = Number(match[2]);
    return hours < 24 && minutes < 60 ? hours * 60 + minutes : -1;
  }
}
