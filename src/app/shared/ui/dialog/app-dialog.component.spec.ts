import { ComponentFixture, TestBed } from '@angular/core/testing';

import { AppDialogComponent } from './app-dialog.component';

describe('AppDialogComponent', () => {
  let fixture: ComponentFixture<AppDialogComponent>;
  let component: AppDialogComponent;

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [AppDialogComponent] });
    fixture = TestBed.createComponent(AppDialogComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('title', 'Detalhes do filme');
    fixture.detectChanges();
  });

  afterEach(() => {
    fixture.destroy();
  });

  it('opens and closes a native modal dialog with accessible labelling', () => {
    const dialog = fixture.nativeElement.querySelector('dialog') as HTMLDialogElement;
    expect(dialog.open).toBeFalse();
    expect(dialog.getAttribute('aria-label')).toBe('Detalhes do filme');
    expect(dialog.querySelector('h2')?.textContent).toContain('Detalhes do filme');

    component.open();
    expect(dialog.open).toBeTrue();

    component.close();
    expect(dialog.open).toBeFalse();
  });

  it('closes through the close button and emits closed when dialog closes', () => {
    const dialog = fixture.nativeElement.querySelector('dialog') as HTMLDialogElement;
    const closed = spyOn(component.closed, 'emit');
    dialog
      .querySelector('button[aria-label="Fechar"]')!
      .dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(dialog.open).toBeFalse();

    dialog.dispatchEvent(new Event('close'));
    expect(closed).toHaveBeenCalled();
  });
});
