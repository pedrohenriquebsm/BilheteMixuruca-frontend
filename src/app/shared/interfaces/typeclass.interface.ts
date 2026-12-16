export interface TypeDescriptions {
  summaryDescription?: string | null;
  summaryImage?: string | null;
  detailedDescription?: string | null;
  detailedImage?: string | null;
}

export interface TypeClass {
  id?: number;
  name?: string | null;
  alias?: string | null;
  display?: boolean;
  typeDescriptions?: TypeDescriptions | null;
}
