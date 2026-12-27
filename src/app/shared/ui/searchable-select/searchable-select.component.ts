import { Component, ElementRef, computed, inject, input, model, signal } from '@angular/core';
import { normalizeText } from '../../utils/ingresso.utils';

export interface SearchableOption {
  value: string;
  label: string;
  hint?: string;
}

let nextId = 0;

@Component({
  selector: 'app-searchable-select',
  templateUrl: './searchable-select.component.html',
})
export class SearchableSelectComponent {
  readonly options = input<SearchableOption[]>([]);
  readonly value = model('');
  readonly placeholder = input('Selecione');
  readonly ariaLabel = input('Selecione uma opção');
  readonly emptyMessage = input('Nenhuma opção encontrada');
  readonly disabled = input(false);
  readonly loading = input(false);
  readonly inputId = input('');

  private readonly host = inject(ElementRef<HTMLElement>);
  protected readonly searchId = `searchable-select-${nextId++}`;

  protected readonly query = signal('');
  protected readonly open = signal(false);
  protected readonly activeIndex = signal(-1);

  protected readonly listboxId = `${this.searchId}-listbox`;

  protected readonly filtered = computed<SearchableOption[]>(() => {
    const options = this.options();
    const query = normalizeText(this.query());
    const limit = 100;
    if (!query) {
      return options.slice(0, limit);
    }
    return options
      .filter((option) => {
        const label = normalizeText(option.label);
        const hint = normalizeText(option.hint);
        return label.includes(query) || hint.includes(query);
      })
      .slice(0, limit);
  });

  protected readonly selectedOption = computed(
    () => this.options().find((option) => option.value === this.value()) ?? null
  );

  protected readonly displayValue = computed(() =>
    this.open() ? this.query() : this.selectedOption()?.label ?? ''
  );

  protected readonly activeOptionId = computed(() => {
    const index = this.activeIndex();
    return index >= 0 ? `${this.searchId}-opt-${index}` : null;
  });

  protected onFocus(): void {
    if (this.disabled() || this.loading()) {
      return;
    }
    this.open.set(true);
    this.query.set('');
    this.activeIndex.set(-1);
  }

  protected onInput(event: Event): void {
    const value = (event.target as HTMLInputElement | null)?.value ?? '';
    this.open.set(true);
    this.query.set(value);
    this.activeIndex.set(0);
  }

  protected onBlur(): void {
    setTimeout(() => {
      if (!this.host.nativeElement.contains(document.activeElement)) {
        this.close();
      }
    }, 120);
  }

  protected onKeydown(event: KeyboardEvent): void {
    if (this.disabled() || this.loading()) {
      return;
    }

    const options = this.filtered();

    switch (event.key) {
      case 'ArrowDown': {
        event.preventDefault();
        if (!this.open()) {
          this.onFocus();
        }
        if (options.length === 0) {
          return;
        }
        const next = Math.min(this.activeIndex() + 1, options.length - 1);
        this.setActive(next);
        break;
      }
      case 'ArrowUp': {
        event.preventDefault();
        if (options.length === 0) {
          return;
        }
        const next = Math.max(this.activeIndex() - 1, 0);
        this.setActive(next);
        break;
      }
      case 'Enter': {
        if (!this.open()) {
          return;
        }
        event.preventDefault();
        const option = options[this.activeIndex()];
        if (option) {
          this.choose(option);
        }
        break;
      }
      case 'Escape': {
        if (this.open()) {
          event.preventDefault();
          this.close();
        }
        break;
      }
      case 'Tab': {
        this.close();
        break;
      }
      default:
        break;
    }
  }

  protected choose(option: SearchableOption): void {
    this.value.set(option.value);
    this.close();
  }

  protected clear(): void {
    this.value.set('');
    this.query.set('');
    this.activeIndex.set(-1);
    this.open.set(false);
  }

  private setActive(index: number): void {
    this.activeIndex.set(index);
    const id = `${this.searchId}-opt-${index}`;
    setTimeout(() => document.getElementById(id)?.scrollIntoView({ block: 'nearest' }), 0);
  }

  private close(): void {
    this.open.set(false);
    this.query.set('');
    this.activeIndex.set(-1);
  }
}
