export interface TicketValidationField {
  id?: string | null;
  description?: string | null;
  size?: number | null;
  type?: string | null;
}

export interface TicketValidation {
  id?: string | null;
  type?: string | null;
  typeKey?: string | null;
  field?: TicketValidationField | null;
  policy?: boolean;
  pair?: boolean;
  multiple?: number;
  policyComplyRequired?: boolean;
  single?: boolean;
  extraDocuments?: string[] | null;
}

/**
 * Item retornado por
 * /v1/sessions/{sessionId}/sections/{sectionId}/tickets
 *
 * `price` é o valor de bilheteria (sem taxa).
 * `service` e `total` incluem a taxa de serviço e não devem ser usados
 * para exibição/comparação no Bilhete Mixuruca.
 */
export interface Ticket {
  id: string;
  name?: string | null;
  price?: number | null;
  service?: number | null;
  tax?: number | null;
  total?: number | null;
  maxQuantity?: number | null;
  help?: string | null;
  promotion?: string | null;
  validation?: TicketValidation | null;
  order?: number;
  mensagem?: string | null;
  boxOfficeId?: string | null;
  boxOfficeName?: string | null;
  externalCode?: string | null;
  externalValue?: number | null;
  corporationId?: string | null;
  timeZone?: string | null;
  partnershipTicket?: boolean;
  pairTicket?: boolean;
  multiple?: number;
  groupValidation?: boolean;
  transferValue?: boolean;
  rebateValue?: boolean;
  boxOfficeValidationType?: string | null;
  registeredOnly?: boolean;
  highlight?: boolean;
  image?: string | null;
  groupName?: string | null;
  autoRedeem?: boolean;
  footerHelp?: string | null;
}

export interface TicketsResponse {
  default?: Ticket[] | null;
}
