import { Component, ElementRef, EventEmitter, forwardRef, HostBinding, HostListener, Input, Output, ViewChild } from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';

export interface SearchSelectOption {
  value: any;
  label: string;
}

/**
 * Lightweight searchable dropdown (no jQuery) that works with formControlName / ngModel.
 * Type to filter, Arrow keys to move, Enter to pick, Esc to close.
 */
@Component({
  selector: 'app-search-select',
  templateUrl: './search-select.component.html',
  styleUrls: ['./search-select.component.css'],
  providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => SearchSelectComponent), multi: true }]
})
export class SearchSelectComponent implements ControlValueAccessor {
  @Input() options: SearchSelectOption[] = [];
  @Input() placeholder = 'Select';
  @Input() searchPlaceholder = 'Search...';
  /** Label for the "no selection" entry (value ''); set to null to hide it. */
  @Input() allLabel: string | null = 'All';
  @Input() inputId?: string;
  /** Value that represents "no selection" (used by the allLabel entry). */
  @Input() emptyValue: any = '';
  /** Emits the newly picked value (use instead of a native (change) handler). */
  @Output() selectionChange = new EventEmitter<any>();

  @HostBinding('class.ss-host') readonly hostClass = true;

  @ViewChild('searchBox') searchBox?: ElementRef<HTMLInputElement>;

  value: any = '';

  /** Loose equality so '5' and 5 match (native selects always yielded strings). */
  same(a: any, b: any): boolean {
    if (a === b) return true;
    if (a == null || b == null) return false;
    return String(a) === String(b);
  }

  get isEmpty(): boolean {
    return this.value == null || this.value === '' || this.same(this.value, this.emptyValue);
  }

  open = false;
  disabled = false;
  term = '';
  activeIndex = 0;

  private onChange: (v: any) => void = () => { };
  private onTouched: () => void = () => { };

  constructor(private elementRef: ElementRef) { }

  get selectedLabel(): string {
    const match = (this.options || []).find((o) => this.same(o.value, this.value));
    if (match) return match.label;
    return this.isEmpty ? (this.allLabel ?? this.placeholder) : String(this.value);
  }

  get filtered(): SearchSelectOption[] {
    const t = this.term.trim().toLowerCase();
    const all = this.options || [];
    const list = t ? all.filter((o) => String(o.label ?? '').toLowerCase().includes(t)) : all;
    return this.allLabel !== null && !t ? [{ value: this.emptyValue, label: this.allLabel }, ...list] : list;
  }

  toggle(): void {
    if (this.disabled) return;
    this.open ? this.close() : this.openPanel();
  }

  openPanel(): void {
    this.open = true;
    this.term = '';
    const idx = this.filtered.findIndex((o) => this.same(o.value, this.value));
    this.activeIndex = idx >= 0 ? idx : 0;
    setTimeout(() => {
      this.searchBox?.nativeElement.focus();
      this.scrollActiveIntoView();
    });
  }

  close(): void {
    if (!this.open) return;
    this.open = false;
    this.onTouched();
  }

  select(option: SearchSelectOption): void {
    const changed = !this.same(option.value, this.value);
    this.value = option.value;
    this.onChange(this.value);
    this.close();
    if (changed) this.selectionChange.emit(this.value);
  }

  onTermChange(term: string): void {
    this.term = term;
    this.activeIndex = 0;
  }

  onKeydown(event: KeyboardEvent): void {
    const list = this.filtered;
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      this.activeIndex = Math.min(this.activeIndex + 1, list.length - 1);
      this.scrollActiveIntoView();
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      this.activeIndex = Math.max(this.activeIndex - 1, 0);
      this.scrollActiveIntoView();
    } else if (event.key === 'Enter') {
      event.preventDefault();
      if (list[this.activeIndex]) this.select(list[this.activeIndex]);
    } else if (event.key === 'Escape') {
      event.stopPropagation();
      this.close();
    }
  }

  private scrollActiveIntoView(): void {
    setTimeout(() => {
      const el = this.elementRef.nativeElement.querySelector('.ss-option.is-active');
      el?.scrollIntoView({ block: 'nearest' });
    });
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent): void {
    if (this.open && !this.elementRef.nativeElement.contains(event.target)) this.close();
  }

  // ControlValueAccessor
  writeValue(v: any): void { this.value = v === undefined ? this.emptyValue : v; }
  registerOnChange(fn: (v: any) => void): void { this.onChange = fn; }
  registerOnTouched(fn: () => void): void { this.onTouched = fn; }
  setDisabledState(isDisabled: boolean): void { this.disabled = isDisabled; }
}
