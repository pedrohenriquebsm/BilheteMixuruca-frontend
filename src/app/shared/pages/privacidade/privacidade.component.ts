import { Component, OnInit, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { environment } from '../../../../environments/environment';
import { BreadcrumbService } from '../../services/breadcrumb.service';
import { ConsentService } from '../../services/consent.service';
import { SeoService } from '../../services/seo.service';
import { ToastService } from '../../services/toast.service';

@Component({
  selector: 'app-privacidade',
  imports: [RouterLink],
  template: `
    <div class="mx-auto flex max-w-3xl flex-col gap-6 text-base leading-relaxed">
      <div class="flex flex-col gap-1.5">
        <span class="eyebrow">Transparência</span>
        <h1 class="text-3xl font-extrabold tracking-tight text-base-content sm:text-4xl">
          Privacidade e seus dados
        </h1>
        <p class="text-sm text-muted">Última atualização: 27/12/2026</p>
      </div>

      <section
        class="surface-panel flex flex-col gap-3 p-5 sm:p-6"
        aria-labelledby="dados-locais"
      >
        <h2 id="dados-locais" class="text-xl font-bold text-base-content">
          Dados salvos no seu dispositivo
        </h2>
        <p class="text-muted">
          O Bilhete Mixuruca salva algumas informações no armazenamento local do navegador para
          melhorar a navegação e permitir o uso offline. São elas:
        </p>
        <ul class="list-disc space-y-1.5 pl-5 text-muted marker:text-primary">
          <li><strong class="text-base-content">bm:theme</strong> — sua preferência de tema (claro, escuro ou sistema);</li>
          <li>
            <strong class="text-base-content">bm:selectedCity</strong> e
            <strong class="text-base-content">bm:recentCities</strong> — cidade selecionada e
            cidades recentes;
          </li>
          <li>
            <strong class="text-base-content">bm:watchlist</strong> — filmes favoritos e o menor
            preço observado;
          </li>
          <li>
            <strong class="text-base-content">bm:consent</strong> — sua escolha sobre análises e
            cookies;
          </li>
          <li>
            <strong class="text-base-content">bm:cache:*</strong> — cópias temporárias de estados,
            cidades, catálogo, sessões e detalhes para consulta quando não há conexão;
          </li>
          <li>
            <strong class="text-base-content">bm:installDismissed</strong> — se você dispensou o
            convite de instalação.
          </li>
        </ul>
        <p class="text-muted">
          Esses dados ficam apenas no seu aparelho, não são enviados a nós e podem ser apagados
          limpando os dados do site nas configurações do navegador.
        </p>
      </section>

      <section
        class="surface-panel flex flex-col gap-3 p-5 sm:p-6"
        aria-labelledby="localizacao"
      >
        <h2 id="localizacao" class="text-xl font-bold text-base-content">Localização</h2>
        <p class="text-muted">
          Ao tocar em “Usar minha localização”, o navegador solicita sua permissão e usa a posição
          apenas no próprio aparelho para sugerir a cidade mais próxima da base de cidades
          atendidas. As coordenadas não são enviadas para nossos servidores nem para ferramentas de
          análise.
        </p>
      </section>

      <section class="surface-panel flex flex-col gap-3 p-5 sm:p-6" aria-labelledby="analises">
        <h2 id="analises" class="text-xl font-bold text-base-content">Análises e cookies</h2>
        @if (hasAnalytics) {
          <p class="text-muted">
            Somente com o seu consentimento, usamos uma ferramenta de análise de navegação para
            entender quais páginas e recursos são mais usados. Não enviamos dados pessoais,
            localização precisa ou termos de busca individuais; registramos apenas eventos
            agregados (como cidade selecionada sem coordenadas, filtros usados e compartilhamentos).
            Você pode aceitar ou recusar abaixo e mudar de ideia quando quiser.
          </p>
        } @else {
          <p class="text-muted">
            No momento, nenhuma ferramenta de análise de terceiros está configurada neste build.
            Seu consentimento fica salvo localmente e será respeitado caso o recurso seja ativado.
          </p>
        }

        <div class="surface-soft flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
          <p class="font-semibold text-base-content" role="status">
            Sua escolha:
            @if (consent.status() === 'granted') {
              análises aceitas
            } @else if (consent.status() === 'denied') {
              análises recusadas
            } @else {
              ainda não definida
            }
          </p>
          <div class="flex flex-wrap gap-2">
            <button
              type="button"
              class="btn btn-sm min-h-11 rounded-full"
              [class.btn-primary]="consent.status() === 'granted'"
              [class.btn-outline]="consent.status() !== 'granted'"
              [attr.aria-pressed]="consent.status() === 'granted'"
              (click)="allow()"
            >
              Aceitar análises
            </button>
            <button
              type="button"
              class="btn btn-sm min-h-11 rounded-full"
              [class.btn-primary]="consent.status() === 'denied'"
              [class.btn-outline]="consent.status() !== 'denied'"
              [attr.aria-pressed]="consent.status() === 'denied'"
              (click)="deny()"
            >
              Recusar análises
            </button>
          </div>
        </div>
      </section>

      <section
        class="surface-panel flex flex-col gap-3 p-5 sm:p-6"
        aria-labelledby="notificacoes"
      >
        <h2 id="notificacoes" class="text-xl font-bold text-base-content">
          Notificações de preço
        </h2>
        <p class="text-muted">
          Se você optar por ativar os avisos de preço em
          <a class="link link-primary font-medium" routerLink="/favoritos">Meus favoritos</a>, o
          navegador pedirá permissão e registraremos apenas a assinatura técnica de notificações e a
          lista dos filmes favoritos (cidade, filme e link) para comparar preços de bilheteria e
          avisar quando houver uma queda. Você pode desativar a qualquer momento na mesma página, o
          que remove a assinatura. Não usamos esses dados para publicidade nem os associamos à sua
          identidade.
        </p>
      </section>

      <section
        class="surface-panel flex flex-col gap-3 p-5 sm:p-6"
        aria-labelledby="monitoramento"
      >
        <h2 id="monitoramento" class="text-xl font-bold text-base-content">
          Monitoramento de erros
        </h2>
        <p class="text-muted">
          Quando você aceita as análises e o serviço de monitoramento está configurado, podemos
          registrar uma mensagem resumida de falhas técnicas para corrigir problemas. Não enviamos
          URL completa com filtros, dados pessoais ou localização. Sem consentimento, nada é
          enviado.
        </p>
      </section>

      <section
        class="surface-panel flex flex-col gap-3 p-5 sm:p-6"
        aria-labelledby="links-externos"
      >
        <h2 id="links-externos" class="text-xl font-bold text-base-content">Links externos</h2>
        <p class="text-muted">
          Os botões de compra levam ao site do Ingresso.com; os mapas abrem o Google Maps ou o Waze;
          o calendário pode abrir o Google Calendar; e o compartilhamento pode usar o WhatsApp ou o
          menu do seu sistema. Esses serviços têm suas próprias políticas de privacidade, fora do
          nosso controle.
        </p>
      </section>

      <section class="surface-panel flex flex-col gap-3 p-5 sm:p-6" aria-labelledby="direitos">
        <h2 id="direitos" class="text-xl font-bold text-base-content">Seus direitos (LGPD)</h2>
        <p class="text-muted">
          Você pode acessar, corrigir ou apagar os dados locais limpando o armazenamento do site no
          navegador, revogar o consentimento de análises nesta página e desativar notificações em
          Meus favoritos. Para dúvidas sobre privacidade, entre em contato pelo e-mail de
          privacidade do responsável pelo projeto:
          <a class="link link-primary font-medium" href="mailto:privacidade@bilhetemixuruca.pages.dev">
            privacidade@bilhetemixuruca.pages.dev
          </a>
          .
        </p>
      </section>
    </div>
  `,
})
export class PrivacidadeComponent implements OnInit {
  protected readonly consent = inject(ConsentService);
  protected readonly hasAnalytics = !!environment.ANALYTICS_DOMAIN.trim();

  private readonly seo = inject(SeoService);
  private readonly breadcrumbs = inject(BreadcrumbService);
  private readonly toast = inject(ToastService);

  ngOnInit(): void {
    this.breadcrumbs.set([
      { label: 'Início', link: '/' },
      { label: 'Privacidade' },
    ]);
    this.seo.setPage({
      title: 'Privacidade e seus dados',
      description:
        'Saiba quais dados o Bilhete Mixuruca salva no seu dispositivo, como funciona a localização, as análises com consentimento e os avisos de preço.',
      url: '/privacidade',
    });
  }

  protected allow(): void {
    this.consent.setStatus('granted');
    this.toast.success('Preferência de análises salva.');
  }

  protected deny(): void {
    this.consent.setStatus('denied');
    this.toast.info('Análises recusadas. O app continua funcionando normalmente.');
  }
}
