import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { SpecialistRegistrationComponent } from './specialist-registration';

describe('SpecialistRegistrationComponent', () => {
  let component: SpecialistRegistrationComponent;
  let fixture: ComponentFixture<SpecialistRegistrationComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [SpecialistRegistrationComponent],
      providers: [provideRouter([])],
    }).compileComponents();

    fixture = TestBed.createComponent(SpecialistRegistrationComponent);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should not render a duplicate page navbar', () => {
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.topbar')).toBeNull();
  });

  it('should render the screenshot personal-info fields and Egyptian dialing code', () => {
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('.personal-info-panel')).toBeTruthy();
    expect(root.querySelector('#fullName')).toBeTruthy();
    expect(root.querySelector('#email')).toBeTruthy();
    expect(root.querySelector('#phone')).toBeTruthy();
    expect(root.querySelector('#birthDate')).toBeTruthy();
    expect(root.querySelectorAll('input[name="gender"]').length).toBe(2);
    expect(root.querySelector('.phone-prefix')?.textContent?.trim()).toBe('+20');
    expect(root.querySelector('#country')).toBeNull();
    expect(root.querySelector('#profilePhoto')).toBeNull();
  });

  it('should require valid personal details before continuing', () => {
    expect(component.personalForm.invalid).toBe(true);

    component.personalForm.setValue({
      fullName: 'Manar Mobarke',
      email: 'manar@example.com',
      phone: '01012345678',
      birthDate: '1990-06-15',
      gender: 'female',
    });

    expect(component.personalForm.valid).toBe(true);
  });

  it('should require a birth date and gender before continuing', () => {
    component.personalForm.patchValue({
      fullName: 'Manar Mobarke',
      email: 'manar@example.com',
      phone: '01012345678'
    });

    expect(component.personalForm.controls['birthDate'].invalid).toBe(true);
    expect(component.personalForm.controls['gender'].invalid).toBe(true);
  });

  it('should not preselect required professional answers or availability', () => {
    expect(component.professionalForm.controls['ageGroups'].value).toEqual([]);
    expect(component.professionalForm.controls['workMode'].value).toBe('');
    expect(component.professionalForm.controls['caseCount'].value).toBe('');
    expect(component.medicalServicesForm.invalid).toBe(true);
    expect(component.scheduleForm.controls['platforms'].value).toEqual([]);
    expect(component.scheduleSlots.at(0).get('day')?.value).toBe('');
  });

  it('should reject whitespace-only names and future birth dates', () => {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    const futureDate = [
      tomorrow.getFullYear(),
      String(tomorrow.getMonth() + 1).padStart(2, '0'),
      String(tomorrow.getDate()).padStart(2, '0')
    ].join('-');

    component.personalForm.patchValue({
      fullName: '   ',
      email: 'manar@example.com',
      phone: '01012345678',
      birthDate: futureDate,
      gender: 'female'
    });

    expect(component.personalForm.controls['fullName'].hasError('required')).toBe(true);
    expect(component.personalForm.controls['birthDate'].hasError('futureDate')).toBe(true);
  });

  it('should toggle visibility independently for both account password fields', async () => {
    fixture.detectChanges();
    component.personalForm.setValue({
      fullName: 'Manar Mobarke',
      email: 'manar@example.com',
      phone: '01012345678',
      birthDate: '1990-06-15',
      gender: 'female'
    });
    const continueButton = fixture.nativeElement.querySelector(
      '.personal-info-actions button[type="submit"]'
    ) as HTMLButtonElement;
    continueButton.click();
    await fixture.whenStable();
    fixture.detectChanges();

    const passwordInput = fixture.nativeElement.querySelector('#password') as HTMLInputElement;
    const confirmPasswordInput = fixture.nativeElement.querySelector('#confirmPassword') as HTMLInputElement;
    const visibilityButtons = fixture.nativeElement.querySelectorAll('.password-toggle') as NodeListOf<HTMLButtonElement>;

    expect(passwordInput.type).toBe('password');
    expect(confirmPasswordInput.type).toBe('password');
    expect(visibilityButtons.length).toBe(2);

    visibilityButtons[0].click();
    fixture.detectChanges();

    expect(passwordInput.type).toBe('text');
    expect(confirmPasswordInput.type).toBe('password');
    expect(visibilityButtons[0].getAttribute('aria-pressed')).toBe('true');

    visibilityButtons[1].click();
    fixture.detectChanges();

    expect(passwordInput.type).toBe('text');
    expect(confirmPasswordInput.type).toBe('text');
  });

  it('should require professional details and at least one age group', () => {
    component.currentStep = 4;
    component.professionalForm.patchValue({
      specialization: 'أخصائي نفسي',
      workMode: 'online',
      childExperience: 5,
      adhdExperience: 3,
      caseCount: '10-30'
    });
    component.professionalForm.controls['ageGroups'].setValue([]);

    component.onProfessionalSubmit();

    expect(component.currentStep).toBe(4);
    expect(component.professionalForm.controls['ageGroups'].invalid).toBe(true);

    component.professionalForm.controls['ageGroups'].setValue(['children']);
    component.onProfessionalSubmit();

    expect(component.currentStep).toBe(5);
  });

  it('should reject fractional experience and unrecognized professional selections', () => {
    component.professionalForm.patchValue({
      ageGroups: ['unknown'],
      workMode: 'hybrid',
      childExperience: 2.5,
      adhdExperience: 1,
      caseCount: 'unlisted'
    });

    expect(component.professionalForm.controls['ageGroups'].hasError('invalidSelection')).toBe(true);
    expect(component.professionalForm.controls['workMode'].hasError('invalidOption')).toBe(true);
    expect(component.professionalForm.controls['childExperience'].hasError('integer')).toBe(true);
    expect(component.professionalForm.controls['caseCount'].hasError('invalidOption')).toBe(true);
  });

  it('should require all methodology answers before continuing', () => {
    component.currentStep = 5;

    component.onMethodologySubmit();

    expect(component.currentStep).toBe(5);

    component.methodologyForm.setValue({
      focusStrategy: 'تقسيم المهام إلى خطوات قصيرة.',
      parentCommunication: 'مشاركة التوصيات بلغة واضحة.',
      referralCriteria: 'عند الحاجة إلى تقييم تخصصي إضافي.'
    });
    component.onMethodologySubmit();

    expect(component.currentStep).toBe(6);
  });

  it('should submit medical service selections and continue', () => {
    component.currentStep = 6;

    expect(component.medicalServicesForm.invalid).toBe(true);
    component.medicalServicesForm.setValue({ adhdDiagnosis: 'yes', adhdMedication: 'no' });
    expect(component.medicalServicesForm.valid).toBe(true);
    component.onMedicalServicesSubmit();

    expect(component.currentStep).toBe(7);
  });

  it('should require a certificate name and supported file before continuing', () => {
    component.currentStep = 7;

    component.onCertificatesSubmit();

    expect(component.currentStep).toBe(7);
    expect(component.certificates.at(0).get('name')?.invalid).toBe(true);
    expect(component.certificates.at(0).get('issuer')?.invalid).toBe(true);
    expect(component.certificates.at(0).get('issueDate')?.invalid).toBe(true);
    expect(component.certificates.at(0).get('file')?.hasError('required')).toBe(true);

    component.certificates.at(0).patchValue({
      name: 'دبلوم تخصصي',
      issuer: 'جامعة القاهرة',
      issueDate: '2020-01-01'
    });
    component.certificates.at(0).get('file')?.setValue(
      new File(['certificate'], 'certificate.pdf', { type: 'application/pdf' })
    );
    component.onCertificatesSubmit();

    expect(component.currentStep).toBe(8);
  });

  it('should allow adding and removing certificate entries', () => {
    component.addCertificate();
    expect(component.certificates.length).toBe(2);

    component.removeCertificate(0);
    expect(component.certificates.length).toBe(1);
  });

  it('should reject certificate files larger than 5 megabytes or with unsupported extensions', () => {
    const fileControl = component.certificates.at(0).get('file');
    fileControl?.setValue(new File(['content'], 'certificate.exe'));
    expect(fileControl?.hasError('fileType')).toBe(true);

    fileControl?.setValue(new File([new Uint8Array(5 * 1024 * 1024 + 1)], 'certificate.pdf'));
    expect(fileControl?.hasError('fileSize')).toBe(true);
  });

  it('should require activity names and descriptions before continuing', () => {
    component.currentStep = 8;

    component.onActivitiesSubmit();

    expect(component.currentStep).toBe(8);

    component.activities.at(0).setValue({
      name: 'تدريب الوظائف التنفيذية',
      description: 'أنشطة قصيرة لتحسين التخطيط وإدارة الوقت.'
    });
    component.onActivitiesSubmit();

    expect(component.currentStep).toBe(9);
  });

  it('should support adding and removing activities', () => {
    component.addActivity();
    expect(component.activities.length).toBe(2);

    component.removeActivity(0);
    expect(component.activities.length).toBe(1);
  });

  it('should require online platforms and valid availability times', () => {
    component.currentStep = 9;
    component.scheduleForm.controls['platforms'].setValue([]);
    component.scheduleSlots.at(0).patchValue({ startTime: '20:00', endTime: '16:00' });

    component.onScheduleSubmit();

    expect(component.currentStep).toBe(9);
    expect(component.scheduleForm.controls['platforms'].invalid).toBe(true);
    expect(component.scheduleSlots.at(0).hasError('invalidTimeRange')).toBe(true);

    component.scheduleForm.controls['platforms'].setValue(['zoom']);
    component.scheduleSlots.at(0).patchValue({ day: 'sunday', startTime: '16:00', endTime: '20:00' });
    component.onScheduleSubmit();

    expect(component.currentStep).toBe(10);
  });

  it('should support adding and removing availability slots', () => {
    component.addScheduleSlot();
    expect(component.scheduleSlots.length).toBe(2);

    component.removeScheduleSlot(0);
    expect(component.scheduleSlots.length).toBe(1);
  });

  it('should send review edits back to the selected step', () => {
    component.currentStep = 10;
    component.editStep(4);

    expect(component.currentStep).toBe(4);
    expect(component.submitted).toBe(false);
  });

  it('should block final submission and navigate to the first invalid step', () => {
    component.currentStep = 10;

    component.onRegistrationSubmit();

    expect(component.currentStep).toBe(1);
    expect(component.personalForm.controls['fullName'].touched).toBe(true);
    expect(component.submitted).toBe(false);
  });

  it('should complete the local review only when every registration step is valid', () => {
    component.personalForm.patchValue({
      fullName: 'سارة خالد',
      email: 'sara@example.com',
      phone: '01012345678',
      birthDate: '1990-06-15',
      gender: 'female'
    });
    component.accountForm.setValue({ password: 'password123', confirmPassword: 'password123' });
    component.educationForm.setValue({
      university: 'جامعة القاهرة',
      graduationYear: 2018,
      address: 'القاهرة'
    });
    component.professionalForm.patchValue({
      specialization: 'أخصائي نفسي',
      ageGroups: ['children'],
      workMode: 'online',
      childExperience: 5,
      adhdExperience: 3,
      caseCount: '10-30'
    });
    component.methodologyForm.setValue({
      focusStrategy: 'تقسيم المهام.',
      parentCommunication: 'شرح التوصيات.',
      referralCriteria: 'عند الحاجة.'
    });
    component.medicalServicesForm.setValue({ adhdDiagnosis: 'yes', adhdMedication: 'no' });
    component.certificates.at(0).patchValue({
      name: 'دبلوم تخصصي',
      issuer: 'جامعة القاهرة',
      issueDate: '2020-01-01'
    });
    component.certificates.at(0).get('file')?.setValue(
      new File(['certificate'], 'certificate.pdf', { type: 'application/pdf' })
    );
    component.activities.at(0).setValue({
      name: 'تدريب المهارات',
      description: 'تطبيق نشاط تدريبي.'
    });
    component.scheduleForm.controls['platforms'].setValue(['zoom']);
    component.scheduleSlots.at(0).setValue({
      day: 'sunday',
      startTime: '16:00',
      endTime: '20:00'
    });

    component.currentStep = 10;
    component.onRegistrationSubmit();

    expect(component.submitted).toBe(true);
    expect(component.currentStep).toBe(10);

    fixture.detectChanges();

    const confirmation = fixture.nativeElement.querySelector('.registration-confirmation') as HTMLElement;
    expect(confirmation.textContent).toContain('لم يتم الإرسال');
    expect(confirmation.textContent).toContain('لا يتم تقديم طلب أو إنشاء رقم مرجعي');
    expect(confirmation.textContent).toContain('ربط نموذج التسجيل بخادم آمن');
  });
});
