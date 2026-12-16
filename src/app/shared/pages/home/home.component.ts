import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { State } from '../../interfaces/state.interface';
import { EstadoService } from '../../services/estado.service';

@Component({
  selector: 'app-home',
  imports: [FormsModule],
  templateUrl: './home.component.html',
  styleUrl: './home.component.css',
})
export class HomeComponent {
  estados = signal<State[]>([]);
  estado = '';
  cidade = '';
  loading = signal(true);
  error = signal<string | null>(null);

  private readonly estadoService = inject(EstadoService);
  private readonly router = inject(Router);

  async ngOnInit() {
    await this.load();
  }

  async load() {
    this.loading.set(true);
    this.error.set(null);

    try {
      this.estados.set(await firstValueFrom(this.estadoService.getEstados()));
    } catch (error: unknown) {
      this.error.set(
        error instanceof Error ? error.message : 'Não foi possível carregar os estados.'
      );
    } finally {
      this.loading.set(false);
    }
  }

  onEstadoChange() {
    this.cidade = '';
    this.error.set(null);
  }

  onSubmit() {
    if (!this.cidade) {
      this.error.set('Selecione uma cidade para continuar.');
      return;
    }

    this.router.navigate(['/filmes', this.cidade]);
  }
}
