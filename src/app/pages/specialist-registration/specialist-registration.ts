import { Component } from '@angular/core';
import {
  AbstractControl,
  FormArray,
  FormBuilder,
  FormGroup,
  ReactiveFormsModule,
  ValidationErrors,
  ValidatorFn,
  Validators
} from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';

function nonWhitespaceText(control: AbstractControl): ValidationErrors | null {
  return typeof control.value === 'string' && control.value.trim().length > 0
    ? null
    : { required: true };
}

function minimumTrimmedLength(minimum: number): ValidatorFn {
  return (control) =>
    typeof control.value === 'string' && control.value.trim().length >= minimum
      ? null
      : { minlength: { requiredLength: minimum, actualLength: String(control.value ?? '').trim().length } };
}

function allowedValue(values: readonly string[]): ValidatorFn {
  return (control) => values.includes(control.value) ? null : { invalidOption: true };
}

function allowedValues(values: readonly string[]): ValidatorFn {
  return (control) =>
    Array.isArray(control.value)
      && control.value.length > 0
      && control.value.every((value: unknown) => typeof value === 'string' && values.includes(value))
      ? null
      : { invalidSelection: true };
}

function wholeNumber(control: AbstractControl): ValidationErrors | null {
  if (control.value === null || control.value === '') {
    return null;
  }

  const value = Number(control.value);
  return Number.isInteger(value) ? null : { integer: true };
}

function validNonFutureDate(control: AbstractControl): ValidationErrors | null {
  const value = control.value;
  if (typeof value !== 'string' || value.length === 0) {
    return null;
  }

  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) {
    return { invalidDate: true };
  }

  const [, yearText, monthText, dayText] = match;
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  const date = new Date(year, month - 1, day);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) {
    return { invalidDate: true };
  }

  const today = new Date();
  const todayString = [
    today.getFullYear(),
    String(today.getMonth() + 1).padStart(2, '0'),
    String(today.getDate()).padStart(2, '0')
  ].join('-');
  return value > todayString ? { futureDate: true } : null;
}

@Component({
  selector: 'app-specialist-registration',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './specialist-registration.html',
  styleUrl: './specialist-registration.css'
})
export class SpecialistRegistrationComponent {
  currentStep = 1;
  totalSteps = 10;
  submitted = false;
  showPassword = false;
  showPasswordConfirm = false;
  
  readonly steps = [
    'معلوماتك الشخصية',
    'تأمين الحساب',
    'التعليم',
    'المعلومات المهنية',
    'النهج المهني',
    'الخدمات الطبية',
    'الشهادات',
    'الأنشطة',
    'المنصات والمواعيد',
    'المراجعة'
  ];

  readonly personalForm: FormGroup;
  readonly accountForm: FormGroup;
  readonly educationForm: FormGroup;
  readonly professionalForm: FormGroup;
  readonly methodologyForm: FormGroup;
  readonly medicalServicesForm: FormGroup;
  readonly certificatesForm: FormGroup;
  readonly activitiesForm: FormGroup;
  readonly scheduleForm: FormGroup;

  constructor(private fb: FormBuilder, route: ActivatedRoute) {
    this.personalForm = this.fb.group({
      fullName: ['', [Validators.required, nonWhitespaceText, minimumTrimmedLength(3)]],
      email: ['', [Validators.required, Validators.email]],
      phone: ['', [Validators.required, Validators.pattern(/^01[0125][0-9]{8}$/)]],
      birthDate: ['', [Validators.required, validNonFutureDate]],
      gender: ['', [Validators.required, allowedValue(['female', 'male'])]]
    });

    this.accountForm = this.fb.group(
      {
        password: ['', [Validators.required, Validators.minLength(8)]],
        confirmPassword: ['', [Validators.required, Validators.minLength(8)]]
      },
      { validators: this.passwordsMatchValidator }
    );

    this.educationForm = this.fb.group({
      university: ['', [Validators.required, nonWhitespaceText]],
      graduationYear: ['', [Validators.required, wholeNumber, Validators.min(1960), Validators.max(new Date().getFullYear())]],
      address: ['', [Validators.required, nonWhitespaceText]]
    });

    this.professionalForm = this.fb.group({
      specialization: ['', [Validators.required, nonWhitespaceText]],
      ageGroups: this.fb.nonNullable.control<string[]>([], allowedValues(['children', 'adolescents', 'adults'])),
      workMode: ['', [Validators.required, allowedValue(['online', 'in-person', 'both'])]],
      childExperience: ['', [Validators.required, wholeNumber, Validators.min(0)]],
      adhdExperience: ['', [Validators.required, wholeNumber, Validators.min(0)]],
      caseCount: ['', [Validators.required, allowedValue(['less-than-10', '10-30', '30-50', 'more-than-50'])]]
    });

    this.methodologyForm = this.fb.group({
      focusStrategy: ['', [Validators.required, nonWhitespaceText]],
      parentCommunication: ['', [Validators.required, nonWhitespaceText]],
      referralCriteria: ['', [Validators.required, nonWhitespaceText]]
    });

    this.medicalServicesForm = this.fb.group({
      adhdDiagnosis: ['', [Validators.required, allowedValue(['yes', 'no'])]],
      adhdMedication: ['', [Validators.required, allowedValue(['yes', 'no'])]]
    });

    this.certificatesForm = this.fb.group({
      certificates: this.fb.array([this.createCertificateGroup()], Validators.required)
    });

    this.activitiesForm = this.fb.group({
      activities: this.fb.array([this.createActivityGroup()], Validators.required)
    });

    this.scheduleForm = this.fb.group({
      platforms: this.fb.nonNullable.control<string[]>([], allowedValues(['zoom', 'google-meet', 'microsoft-teams', 'other'])),
      slots: this.fb.array([this.createScheduleSlot()], Validators.required)
    });

    const requestedStep = Number(route.snapshot.queryParamMap.get('step'));
    if (Number.isInteger(requestedStep) && requestedStep >= 1 && requestedStep <= this.totalSteps) {
      this.currentStep = requestedStep;
    }
  }

  get f() {
    return this.personalForm.controls;
  }

  get personalControls() {
    return this.personalForm.controls;
  }

  get accountControls() {
    return this.accountForm.controls;
  }

  get educationControls() {
    return this.educationForm.controls;
  }

  get professionalControls() {
    return this.professionalForm.controls;
  }

  get methodologyControls() {
    return this.methodologyForm.controls;
  }

  get medicalServicesControls() {
    return this.medicalServicesForm.controls;
  }

  get selectedAgeGroups(): string[] {
    return this.professionalForm.controls['ageGroups'].value;
  }

  get certificates(): FormArray {
    return this.certificatesForm.controls['certificates'] as FormArray;
  }

  get activities(): FormArray {
    return this.activitiesForm.controls['activities'] as FormArray;
  }

  get scheduleSlots(): FormArray {
    return this.scheduleForm.controls['slots'] as FormArray;
  }

  get selectedPlatforms(): string[] {
    return this.scheduleForm.controls['platforms'].value;
  }

  get ageGroupLabels(): string[] {
    const labels: Record<string, string> = {
      children: 'الأطفال',
      adolescents: 'المراهقون',
      adults: 'البالغون'
    };

    return this.selectedAgeGroups.map((ageGroup) => labels[ageGroup] ?? ageGroup);
  }

  get selectedPlatformLabels(): string[] {
    const labels: Record<string, string> = {
      zoom: 'Zoom',
      'google-meet': 'Google Meet',
      'microsoft-teams': 'Microsoft Teams',
      other: 'أخرى'
    };

    return this.selectedPlatforms.map((platform) => labels[platform] ?? platform);
  }

  get progressPercent(): number {
    return Math.round((this.currentStep / this.steps.length) * 100);
  }

  passwordsMatchValidator(group: AbstractControl) {
    const password = group.get('password')?.value;
    const confirmPassword = group.get('confirmPassword')?.value;

    return password && confirmPassword && password !== confirmPassword
      ? { passwordMismatch: true }
      : null;
  }

  private certificateFileValidator(control: AbstractControl): ValidationErrors | null {
    const file = control.value as File | null;
    if (!file) {
      return { required: true };
    }

    const allowedExtensions = /\.(pdf|doc|docx|jpg|jpeg|png)$/i;
    if (!allowedExtensions.test(file.name)) {
      return { fileType: true };
    }

    return file.size <= 5 * 1024 * 1024 ? null : { fileSize: true };
  }

  private createCertificateGroup(): FormGroup {
    return this.fb.group({
      name: ['', [Validators.required, nonWhitespaceText]],
      issuer: ['', [Validators.required, nonWhitespaceText]],
      issueDate: ['', Validators.required],
      file: [null, this.certificateFileValidator.bind(this)]
    });
  }

  private createActivityGroup(): FormGroup {
    return this.fb.group({
      name: ['', [Validators.required, nonWhitespaceText]],
      description: ['', [Validators.required, nonWhitespaceText]]
    });
  }

  private createScheduleSlot(day = '', startTime = '', endTime = ''): FormGroup {
    return this.fb.group(
      {
        day: [day, Validators.required],
        startTime: [startTime, Validators.required],
        endTime: [endTime, Validators.required]
      },
      { validators: this.validTimeRange }
    );
  }

  private validTimeRange(group: AbstractControl): ValidationErrors | null {
    const startTime = group.get('startTime')?.value as string;
    const endTime = group.get('endTime')?.value as string;

    return startTime && endTime && startTime >= endTime
      ? { invalidTimeRange: true }
      : null;
  }

  addCertificate(): void {
    this.certificates.push(this.createCertificateGroup());
  }

  removeCertificate(index: number): void {
    this.certificates.removeAt(index);
    this.certificates.markAsDirty();
  }

  onCertificateFileSelected(index: number, event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0] ?? null;
    const fileControl = this.certificates.at(index).get('file');

    if (!fileControl) {
      throw new Error('Certificate file control is missing.');
    }

    fileControl.setValue(file);
    fileControl.markAsTouched();

    if (file && fileControl.invalid) {
      input.value = '';
    }
  }

  onAgeGroupChange(ageGroup: string, event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;
    const selected = new Set(this.selectedAgeGroups);

    if (checked) {
      selected.add(ageGroup);
    } else {
      selected.delete(ageGroup);
    }

    this.professionalForm.controls['ageGroups'].setValue([...selected]);
    this.professionalForm.controls['ageGroups'].markAsTouched();
  }

  onPlatformChange(platform: string, event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;
    const selected = new Set(this.selectedPlatforms);

    if (checked) {
      selected.add(platform);
    } else {
      selected.delete(platform);
    }

    this.scheduleForm.controls['platforms'].setValue([...selected]);
    this.scheduleForm.controls['platforms'].markAsTouched();
  }

  addActivity(): void {
    this.activities.push(this.createActivityGroup());
  }

  removeActivity(index: number): void {
    this.activities.removeAt(index);
    this.activities.markAsDirty();
  }

  addScheduleSlot(): void {
    this.scheduleSlots.push(this.createScheduleSlot());
  }

  removeScheduleSlot(index: number): void {
    this.scheduleSlots.removeAt(index);
    this.scheduleSlots.markAsDirty();
  }

  editStep(step: number): void {
    this.submitted = false;
    this.currentStep = step;
  }

  dayLabel(day: string): string {
    const labels: Record<string, string> = {
      saturday: 'السبت',
      sunday: 'الأحد',
      monday: 'الاثنين',
      tuesday: 'الثلاثاء',
      wednesday: 'الأربعاء',
      thursday: 'الخميس',
      friday: 'الجمعة'
    };

    return labels[day] ?? day;
  }

  onSubmit(): void {
    this.personalForm.markAllAsTouched();

    if (this.personalForm.invalid) {
      return;
    }

    console.log('Personal information:', this.personalForm.value);
    this.goNext();
  }

  goBack(): void {
    if (this.currentStep > 1) {
      this.currentStep -= 1;
    }
  }

  goNext(): void {
    if (this.currentStep < this.steps.length) {
      this.currentStep += 1;
    }
  }

  onAccountSubmit(): void {
    this.accountForm.markAllAsTouched();

    if (this.accountForm.invalid) {
      return;
    }

    console.log('Account details:', this.accountForm.value);
    this.goNext();
  }

  onEducationSubmit(): void {
    this.educationForm.markAllAsTouched();

    if (this.educationForm.invalid) {
      return;
    }

    console.log('Education details:', this.educationForm.value);
    this.goNext();
  }

  onProfessionalSubmit(): void {
    this.professionalForm.markAllAsTouched();

    if (this.professionalForm.invalid) {
      return;
    }

    console.log('Professional information:', this.professionalForm.value);
    this.goNext();
  }

  onMethodologySubmit(): void {
    this.methodologyForm.markAllAsTouched();

    if (this.methodologyForm.invalid) {
      return;
    }

    console.log('Professional methodology:', this.methodologyForm.value);
    this.goNext();
  }

  onMedicalServicesSubmit(): void {
    this.medicalServicesForm.markAllAsTouched();

    if (this.medicalServicesForm.invalid) {
      return;
    }

    console.log('Medical services:', this.medicalServicesForm.value);
    this.goNext();
  }

  onCertificatesSubmit(): void {
    this.certificatesForm.markAllAsTouched();

    if (this.certificatesForm.invalid) {
      return;
    }

    console.log('Certificates:', this.certificatesForm.value);
    this.goNext();
  }

  onActivitiesSubmit(): void {
    this.activitiesForm.markAllAsTouched();

    if (this.activitiesForm.invalid) {
      return;
    }

    console.log('Activities:', this.activitiesForm.value);
    this.goNext();
  }

  onScheduleSubmit(): void {
    this.scheduleForm.markAllAsTouched();

    if (this.scheduleForm.invalid) {
      return;
    }

    console.log('Platforms and availability:', this.scheduleForm.value);
    this.goNext();
  }

  onRegistrationSubmit(): void {
    const formsByStep = [
      this.personalForm,
      this.accountForm,
      this.educationForm,
      this.professionalForm,
      this.methodologyForm,
      this.medicalServicesForm,
      this.certificatesForm,
      this.activitiesForm,
      this.scheduleForm
    ];

    const firstInvalidStep = formsByStep.findIndex((form) => form.invalid);
    if (firstInvalidStep !== -1) {
      formsByStep[firstInvalidStep].markAllAsTouched();
      this.currentStep = firstInvalidStep + 1;
      return;
    }

    this.submitted = true;
  }
}