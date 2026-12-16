# Bilhete Mixuruca
Este projeto foi desenvolvido utilizando angular v19, e posteriormente atualizado para o angular v20 e posteriormente atualizado para o angular v21.
#
Foi utilizado neste projeto:
- api ingresso.com
- deployment com cloudflare pages e workers
- tailwindcss
- daisyUi

## Preços

Os preços exibidos são os valores de bilheteria/totem, **sem a taxa de serviço**
do checkout online (`ticket.price`, não `ticket.total`).

## Cloudflare Worker

O Worker usado como proxy/cache de `/api0` e `/api1` está documentado em
[`docs/cloudflare-worker.md`](docs/cloudflare-worker.md).
