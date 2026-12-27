import { ComponentFixture, TestBed } from '@angular/core/testing';

import { ToastService } from '../../services/toast.service';
import { ToastContainerComponent } from './toast-container.component';

describe('ToastContainerComponent', () => {
  let fixture: ComponentFixture<ToastContainerComponent>;
  let toast: ToastService;

  beforeEach(() => {
    jasmine.clock().install();
    TestBed.configureTestingModule({ imports: [ToastContainerComponent] });
    toast = TestBed.inject(ToastService);
    fixture = TestBed.createComponent(ToastContainerComponent);
    fixture.detectChanges();
  });

  afterEach(() => {
    fixture.destroy();
    jasmine.clock().uninstall();
  });

  it('renders toasts, caps the stack and auto-dismisses after the duration', () => {
    toast.show('Primeiro', 'info', 1000);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Primeiro');

    for (let i = 0; i < 5; i++) {
      toast.show(`Mensagem ${i}`, i === 4 ? 'error' : 'success');
    }
    fixture.detectChanges();
    const rendered = fixture.nativeElement.querySelectorAll('[role="status"]');
    expect(rendered.length).toBe(4);
    expect(fixture.nativeElement.textContent).not.toContain('Primeiro');
    expect(fixture.nativeElement.textContent).toContain('Mensagem 4');

    jasmine.clock().tick(1000);
    fixture.detectChanges();
    expect(toast.toasts().some((item) => item.message === 'Mensagem 0')).toBeFalse();
  });

  it('dismisses when clicking the close button', () => {
    toast.error('Falha ao salvar');
    fixture.detectChanges();
    const button = fixture.nativeElement.querySelector(
      'button[aria-label="Fechar notificação"]'
    ) as HTMLButtonElement;
    button.click();
    fixture.detectChanges();
    expect(toast.toasts()).toEqual([]);
    expect(fixture.nativeElement.textContent).not.toContain('Falha ao salvar');
  });

  it('keeps error toasts visible longer than info toasts', () => {
    toast.error('Erro longo');
    jasmine.clock().tick(4500);
    expect(toast.toasts().length).toBe(1);
    jasmine.clock().tick(1500);
    expect(toast.toasts().length).toBe(0);
  });
});
