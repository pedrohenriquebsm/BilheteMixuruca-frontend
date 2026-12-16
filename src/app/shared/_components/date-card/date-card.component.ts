import { CurrencyPipe } from '@angular/common';
import { Component, EventEmitter, Input, Output } from '@angular/core';

@Component({
  selector: 'app-date-card',
  imports: [CurrencyPipe],
  templateUrl: './date-card.component.html',
  styleUrl: './date-card.component.css',
})
export class DateCardComponent {
  @Input() dateLabel: string = '';
  @Input() dayOfWeek: string = '';
  @Input() isToday: boolean = false;
  @Input() minPrice: number | null = null;
  @Input() active: boolean = false;
  @Input() empty: boolean = false;

  @Output() click = new EventEmitter<void>();

  onClick() {
    this.click.emit();
  }
}
