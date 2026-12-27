import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AppComponent } from './app.component';

describe('AppComponent', () => {
  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [AppComponent],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
  });

  it('should create the app', () => {
    const fixture = TestBed.createComponent(AppComponent);
    const app = fixture.componentInstance;
    expect(app).toBeTruthy();
  });

  it('should have the BilheteMixuruca title property', () => {
    const fixture = TestBed.createComponent(AppComponent);
    const app = fixture.componentInstance;
    expect(app.title).toEqual('BilheteMixuruca');
  });

  it('renders the header, main landmark, skip link and privacy footer', () => {
    const fixture = TestBed.createComponent(AppComponent);
    fixture.detectChanges();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('header')).toBeTruthy();
    expect(compiled.querySelector('main#conteudo-principal')?.getAttribute('tabindex')).toBe(
      '-1'
    );
    expect(compiled.querySelector('a[href="#conteudo-principal"]')?.textContent).toContain(
      'Pular para o conteúdo'
    );
    expect(compiled.textContent).toContain('Preços de bilheteria/totem, sem taxa de serviço.');
    expect(compiled.textContent).not.toContain('Hello, BilheteMixuruca');
  });
});
