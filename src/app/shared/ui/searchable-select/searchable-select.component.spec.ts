import { ComponentFixture, TestBed } from '@angular/core/testing';

import {
  SearchableOption,
  SearchableSelectComponent,
} from './searchable-select.component';

const options: SearchableOption[] = [
  { value: 'SP', label: 'São Paulo', hint: '1 cidade' },
  { value: 'RJ', label: 'Rio de Janeiro', hint: '2 cidades' },
  { value: 'MG', label: 'Minas Gerais', hint: '3 cidades' },
];

describe('SearchableSelectComponent', () => {
  let fixture: ComponentFixture<SearchableSelectComponent>;
  let component: SearchableSelectComponent;

  beforeEach(() => {
    jasmine.clock().install();
    TestBed.configureTestingModule({ imports: [SearchableSelectComponent] });
    fixture = TestBed.createComponent(SearchableSelectComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('options', options);
    fixture.componentRef.setInput('placeholder', 'Buscar estado');
    fixture.componentRef.setInput('ariaLabel', 'Estado');
    fixture.detectChanges();
  });

  afterEach(() => {
    fixture.destroy();
    jasmine.clock().uninstall();
  });

  function input(): HTMLInputElement {
    return fixture.nativeElement.querySelector(
      'input[role="combobox"]'
    ) as HTMLInputElement;
  }

  it('exposes combobox ARIA and filters options accent-insensitively', () => {
    const field = input();
    expect(field.getAttribute('aria-label')).toBe('Estado');
    expect(field.getAttribute('aria-haspopup')).toBe('listbox');
    expect(field.getAttribute('aria-expanded')).toBe('false');

    field.dispatchEvent(new Event('focus'));
    fixture.detectChanges();
    expect(field.getAttribute('aria-expanded')).toBe('true');
    expect(fixture.nativeElement.querySelectorAll('[role="option"]').length).toBe(3);

    field.value = 'sao';
    field.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    const rendered = Array.from(
      fixture.nativeElement.querySelectorAll('[role="option"]')
    ) as HTMLElement[];
    expect(rendered.length).toBe(1);
    expect(rendered[0].textContent).toContain('São Paulo');
    expect(rendered[0].getAttribute('aria-selected')).toBe('false');
  });

  it('supports keyboard navigation, Enter selection, Escape and clear', () => {
    const field = input();
    field.dispatchEvent(new Event('focus'));
    fixture.detectChanges();
    field.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown' }));
    fixture.detectChanges();
    expect(field.getAttribute('aria-activedescendant')).toContain('-opt-0');
    field.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown' }));
    field.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp' }));
    fixture.detectChanges();
    expect(field.getAttribute('aria-activedescendant')).toContain('-opt-0');

    field.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    fixture.detectChanges();
    expect(component.value()).toBe('SP');
    expect(field.value).toBe('São Paulo');

    field.dispatchEvent(new Event('focus'));
    field.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    fixture.detectChanges();
    expect(field.getAttribute('aria-expanded')).toBe('false');

    const clear = fixture.nativeElement.querySelector(
      'button[aria-label="Limpar seleção"]'
    ) as HTMLButtonElement;
    expect(clear).toBeTruthy();
    clear.click();
    fixture.detectChanges();
    expect(component.value()).toBe('');
  });

  it('shows the empty message and ignores interaction while disabled', () => {
    const field = input();
    field.dispatchEvent(new Event('focus'));
    field.value = 'inexistente';
    field.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Nenhuma opção encontrada');

    fixture.componentRef.setInput('disabled', true);
    fixture.componentRef.setInput('options', options);
    fixture.detectChanges();
    expect(field.disabled).toBeTrue();
    field.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown' }));
    fixture.detectChanges();
    expect(component.value()).toBe('');
  });
});
