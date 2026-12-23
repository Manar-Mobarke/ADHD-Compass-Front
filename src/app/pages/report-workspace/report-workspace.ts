import { Component, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { SpecialistSidebarComponent } from '../../components/specialist-sidebar/specialist-sidebar';
import type { SpecialistSidebarSection } from '../../components/specialist-sidebar/specialist-sidebar';
import { ReportSessionStore } from '../../services/report-session-store';
import type { Appointment } from '../specialist-dashboard/specialist-dashboard';

type ReportMode = 'create' | 'edit' | 'view';
type ReportSection = 'child' | 'family';
type FormatAction = 'bold' | 'list' | 'align';

const FAMILY_SEPARATOR = '\n\n--- الأسرة / الأهل ---\n';

@Component({
  selector: 'app-report-workspace',
  standalone: true,
  imports: [SpecialistSidebarComponent],
  templateUrl: './report-workspace.html',
  styleUrl: './report-workspace.css'
})
export class ReportWorkspaceComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly reportSessionStore = inject(ReportSessionStore);

  readonly mode = signal<ReportMode>('create');
  readonly appointment = signal<Appointment | null>(null);
  readonly isLoading = signal(true);
  readonly errorMessage = signal('');
  readonly reportDraft = signal('');
  readonly familyDraft = signal('');
  readonly reportTextDir = signal<'rtl' | 'ltr'>('rtl');
  readonly childBold = signal(false);
  readonly familyBold = signal(false);

  constructor() {
    this.loadReport();
  }

  get pageTitle(): string {
    const titles: Record<ReportMode, string> = {
      create: 'كتابة التقرير',
      edit: 'استكمال التقرير',
      view: 'عرض التقرير'
    };
    return titles[this.mode()];
  }

  get isReadOnly(): boolean {
    return this.mode() === 'view';
  }

  reportSessionKindLabel(appointment: Appointment): string {
    if (appointment.sessionKind === 'assessment') return 'جلسة تقييم';
    if (appointment.sessionKind === 'follow_up') return 'جلسة متابعة';
    return 'الجلسة';
  }

  formattedDate(dateStr: string): string {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
    if (!match) return 'تاريخ غير صالح';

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

  formatTime(time: string): string {
    const [hourText, minute] = time.split(':');
    const hour = Number(hourText);
    if (!Number.isInteger(hour) || hour < 0 || hour > 23 || !/^\d{2}$/.test(minute ?? '')) {
      return 'وقت غير صالح';
    }
    return `${String(hour % 12 || 12).padStart(2, '0')}:${minute} ${hour >= 12 ? 'م' : 'ص'}`;
  }

  sessionDurationLabel(appointment: Appointment): string {
    const minutes = this.minutesFromTime(appointment.endTime) - this.minutesFromTime(appointment.startTime);
    return minutes > 0 ? `${minutes} دقيقة` : 'غير محددة';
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

  applyFormat(section: ReportSection, action: FormatAction): void {
    if (this.isReadOnly) return;
    if (action === 'align') {
      this.reportTextDir.update((direction) => direction === 'rtl' ? 'ltr' : 'rtl');
      return;
    }
    if (action === 'bold') {
      (section === 'child' ? this.childBold : this.familyBold).update((value) => !value);
      return;
    }

    const target = section === 'child' ? this.reportDraft : this.familyDraft;
    const current = target();
    target.set(current ? `${current}\n• ` : '• ');
  }

  saveReport(completed: boolean): void {
    const appointment = this.appointment();
    const reportText = this.buildReportText();
    if (!appointment || this.isReadOnly || !reportText) {
      this.errorMessage.set('يرجى كتابة محتوى التقرير قبل الحفظ.');
      return;
    }

    try {
      const current = this.reportSessionStore.apply(appointment);
      if (!current || current.status !== 'completed' || current.reportStatus === 'completed') {
        this.errorMessage.set('لا يمكن تعديل التقرير حسب حالة الجلسة الحالية.');
        return;
      }

      const updatedAppointment: Appointment = {
        ...current,
        reportStatus: completed ? 'completed' : 'draft',
        reportText
      };
      this.reportSessionStore.update(
        updatedAppointment.id,
        updatedAppointment.reportStatus ?? 'pending',
        updatedAppointment.reportText ?? ''
      );
      this.appointment.set(updatedAppointment);
      this.setDraftFields(reportText);

      const nextMode: ReportMode = completed ? 'view' : 'edit';
      this.mode.set(nextMode);
      this.errorMessage.set(completed ? 'تم اعتماد التقرير بنجاح.' : 'تم حفظ التقرير كمسودة.');
      void this.router.navigate(['/report', appointment.id, nextMode], {
        replaceUrl: true,
        state: { appointment: updatedAppointment }
      }).then(
        (navigated) => {
          if (!navigated) this.errorMessage.set('تم الحفظ، لكن تعذر تحديث عنوان الصفحة.');
        },
        () => this.errorMessage.set('تم الحفظ، لكن تعذر تحديث عنوان الصفحة.')
      );
    } catch {
      this.errorMessage.set('تعذر حفظ التقرير. تحقق من مساحة التخزين وأعد المحاولة.');
    }
  }

  returnToSessions(): void {
    void this.router.navigate(['/specialist-dashboard'], { state: { activeSection: 'sessions' } }).then(
      (navigated) => {
        if (!navigated) this.errorMessage.set('تعذر العودة إلى قائمة الجلسات.');
      },
      () => this.errorMessage.set('تعذر العودة إلى قائمة الجلسات.')
    );
  }

  private loadReport(): void {
    this.isLoading.set(true);
    const appointmentId = Number(this.route.snapshot.paramMap.get('appointmentId'));
    const mode = this.route.snapshot.paramMap.get('mode');
    if (!Number.isInteger(appointmentId) || appointmentId <= 0 || !this.isReportMode(mode)) {
      this.errorMessage.set('رابط التقرير غير صالح.');
      this.isLoading.set(false);
      return;
    }

    try {
      const navigationAppointment: unknown =
        this.router.getCurrentNavigation()?.extras.state?.['appointment'];
      const navigationTarget = this.isAppointment(navigationAppointment)
        && navigationAppointment.id === appointmentId
        ? navigationAppointment
        : this.readSavedAppointments().find((item) => item.id === appointmentId);
      const appointment = navigationTarget
        ? this.reportSessionStore.apply(navigationTarget)
        : undefined;
      if (!appointment) {
        this.errorMessage.set('لم يتم العثور على بيانات الجلسة.');
      } else if (appointment.status !== 'completed') {
        this.errorMessage.set('لا يمكن كتابة تقرير قبل إكمال الجلسة.');
      } else if (mode === 'view' && (appointment.reportStatus !== 'completed' || !appointment.reportText)) {
        this.errorMessage.set('لا يوجد تقرير مكتمل لعرضه.');
      } else if (mode === 'edit' && appointment.reportStatus !== 'draft') {
        this.errorMessage.set('لا توجد مسودة تقرير لاستكمالها.');
      } else if (mode === 'create' && appointment.reportStatus && appointment.reportStatus !== 'pending') {
        this.errorMessage.set('يوجد تقرير لهذه الجلسة بالفعل.');
      } else {
        this.reportSessionStore.remember(appointment);
        this.appointment.set(appointment);
        this.mode.set(mode);
        this.setDraftFields(appointment.reportText ?? '');
      }
    } catch {
      this.errorMessage.set('تعذر تحميل بيانات التقرير المحفوظة.');
    }
    this.isLoading.set(false);
  }

  private buildReportText(): string {
    const child = this.reportDraft().trim();
    const family = this.familyDraft().trim();
    if (child && family) return `${child}${FAMILY_SEPARATOR}${family}`;
    return child || family;
  }

  private setDraftFields(reportText: string): void {
    const parts = reportText.split(FAMILY_SEPARATOR);
    this.reportDraft.set(parts[0] ?? '');
    this.familyDraft.set(parts[1] ?? '');
  }

  private readSavedAppointments(): Appointment[] {
    const saved = localStorage.getItem('adhd_specialist_appointments');
    const parsed: unknown = saved ? JSON.parse(saved) : [];
    if (!Array.isArray(parsed)) throw new Error('Invalid saved appointment data');
    const appointments: Appointment[] = [];
    for (const item of parsed) {
      if (!this.isAppointment(item)) throw new Error('Invalid appointment record');
      appointments.push(item);
    }
    return appointments;
  }

  private isReportMode(value: string | null): value is ReportMode {
    return value === 'create' || value === 'edit' || value === 'view';
  }

  private isAppointment(value: unknown): value is Appointment {
    if (typeof value !== 'object' || value === null) return false;
    const record = value as Record<string, unknown>;
    const dayKeys: readonly Appointment['dayKey'][] = [
      'saturday',
      'sunday',
      'monday',
      'tuesday',
      'wednesday',
      'thursday',
      'friday'
    ];
    const statuses: readonly Appointment['status'][] = [
      'available',
      'booked',
      'confirmed',
      'in_progress',
      'completed',
      'cancelled'
    ];
    return typeof record['id'] === 'number'
      && typeof record['patientName'] === 'string'
      && typeof record['dayKey'] === 'string'
      && dayKeys.some((dayKey) => dayKey === record['dayKey'])
      && typeof record['dateStr'] === 'string'
      && typeof record['startTime'] === 'string'
      && typeof record['endTime'] === 'string'
      && (record['sessionType'] === 'online' || record['sessionType'] === 'in_person')
      && typeof record['status'] === 'string'
      && statuses.some((status) => status === record['status'])
      && (record['reportStatus'] === undefined
        || record['reportStatus'] === 'pending'
        || record['reportStatus'] === 'draft'
        || record['reportStatus'] === 'completed')
      && (record['reportText'] === undefined || typeof record['reportText'] === 'string');
  }

  private minutesFromTime(time: string): number {
    const match = /^(\d{2}):(\d{2})$/.exec(time);
    if (!match) return -1;
    const hours = Number(match[1]);
    const minutes = Number(match[2]);
    return hours < 24 && minutes < 60 ? hours * 60 + minutes : -1;
  }
}
