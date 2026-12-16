import { CurrencyPipe } from '@angular/common';
import { Component, EventEmitter, Input, Output } from '@angular/core';

@Component({
  selector: 'app-movie-sessions',
  imports: [CurrencyPipe],
  templateUrl: './movie-sessions.component.html',
  styleUrl: './movie-sessions.component.css',
})
export class MovieSessionsComponent {
  @Input() cinemaName: string = 'Nome';
  @Input() room: string = '';
  @Input() horario: string = '00:00';
  @Input() data: string = 'dd-mm-yyyy';
  @Input() diaSemana: string = 'n-feira';
  @Input() fullPrice: number | null = null;
  @Input() halfPrice: number | null = null;
  @Input() priceLabel: string = 'Inteira';
  @Input() pricePending: boolean = false;
  @Input() link: string | null = null;
  @Input() enabled: boolean = true;
  @Input() blockMessage: string = '';
  @Input() types: string[] = [];
  @Input() isMidnight: boolean = false;
  @Input() midnightMessage: string = '';

  @Output() click = new EventEmitter<void>();

  expanded = false;

  toggleDetails() {
    this.expanded = !this.expanded;
  }

  onClick() {
    this.click.emit();
  }
}
