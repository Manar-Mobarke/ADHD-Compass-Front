import { Component, EventEmitter, Input, Output } from '@angular/core';
import { RouterLink } from '@angular/router';

export type SpecialistSidebarSection = 'calendar' | 'sessions';
type SpecialistSidebarActiveSection = SpecialistSidebarSection | 'case' | null;

@Component({
  selector: 'app-specialist-sidebar',
  standalone: true,
  imports: [RouterLink],
  templateUrl: './specialist-sidebar.html',
  styleUrl: './specialist-sidebar.css'
})
export class SpecialistSidebarComponent {
  @Input() activeSection: SpecialistSidebarActiveSection = null;
  @Input() specialistName = 'د. عمر الشريف';
  @Input() specialistTitle = 'أخصائي نفسي سريري';
  @Output() sectionSelected = new EventEmitter<SpecialistSidebarSection>();
  @Output() profileSelected = new EventEmitter<void>();
}
