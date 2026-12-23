import { Injectable } from '@angular/core';
import type { Appointment, ReportStatus } from '../pages/specialist-dashboard/specialist-dashboard';

type ReportFields = Pick<Appointment, 'reportStatus' | 'reportText'>;

@Injectable({ providedIn: 'root' })
export class ReportSessionStore {
  private readonly reports = new Map<number, ReportFields>();

  remember(appointment: Appointment): void {
    if (this.reports.has(appointment.id) || (!appointment.reportStatus && !appointment.reportText)) return;
    this.reports.set(appointment.id, {
      reportStatus: appointment.reportStatus,
      reportText: appointment.reportText
    });
  }

  rememberMany(appointments: readonly Appointment[]): void {
    appointments.forEach((appointment) => this.remember(appointment));
  }

  update(appointmentId: number, reportStatus: ReportStatus, reportText: string): void {
    this.reports.set(appointmentId, { reportStatus, reportText });
  }

  apply(appointment: Appointment): Appointment {
    const report = this.reports.get(appointment.id);
    return report ? { ...appointment, ...report } : appointment;
  }

  applyMany(appointments: readonly Appointment[]): Appointment[] {
    return appointments.map((appointment) => this.apply(appointment));
  }
}
