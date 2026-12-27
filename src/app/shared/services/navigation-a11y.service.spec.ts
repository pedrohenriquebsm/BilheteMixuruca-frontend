import { TestBed } from '@angular/core/testing';
import { NavigationEnd, Router } from '@angular/router';
import { Subject } from 'rxjs';

import { NavigationA11yService } from './navigation-a11y.service';

describe('NavigationA11yService', () => {
  let service: NavigationA11yService;
  let events: Subject<NavigationEnd>;
  let main: HTMLElement;

  beforeEach(() => {
    events = new Subject<NavigationEnd>();
    TestBed.configureTestingModule({
      providers: [{ provide: Router, useValue: { events: events.asObservable() } }],
    });
    service = TestBed.inject(NavigationA11yService);
    main = document.createElement('main');
    main.id = 'conteudo-principal';
    main.tabIndex = -1;
    document.body.appendChild(main);
  });

  afterEach(() => {
    main.remove();
    document.title = '';
  });

  it('announces the page title and focuses main when the path changes', async () => {
    service.start();
    service.start();

    events.next(new NavigationEnd(1, '/', '/'));
    document.title = 'Filme | Bilhete Mixuruca';
    events.next(new NavigationEnd(2, '/filmes/1', '/filmes/1'));
    await new Promise((resolve) => setTimeout(resolve, 10));

    expect(service.announcement()).toBe('Filme | Bilhete Mixuruca');
    expect(document.activeElement).toBe(main);
  });

  it('does not steal focus on query-param-only navigation', async () => {
    const button = document.createElement('button');
    document.body.appendChild(button);
    try {
      service.start();
      events.next(new NavigationEnd(1, '/filmes/1', '/filmes/1'));
      events.next(new NavigationEnd(2, '/filmes/1?aba=emBreve', '/filmes/1?aba=emBreve'));
      await new Promise((resolve) => setTimeout(resolve, 10));

      document.title = 'Mesma página';
      button.focus();
      events.next(new NavigationEnd(3, '/filmes/1?aba=preVenda', '/filmes/1?aba=preVenda'));
      await new Promise((resolve) => setTimeout(resolve, 10));

      expect(document.activeElement).toBe(button);
      expect(service.announcement()).toBe('Mesma página');
    } finally {
      button.remove();
    }
  });
});
