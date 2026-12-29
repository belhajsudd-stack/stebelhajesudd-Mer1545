import { PaymentMethod } from '../types';

export const UNIFIED_PAYMENT_OPTIONS: ReadonlyArray<'Espèces' | 'Chèque' | 'Virement' | 'Traite' | 'Carte'> = [
  'Espèces',
  'Chèque',
  'Virement',
  'Traite',
  'Carte',
];

export type PaymentRefConfig = {
  show: boolean;
  label: string;
  placeholder: string;
  required: boolean;
  errorMessage: string;
  displayPrefix: string;
};

export function normalizePaymentDisplay(payment?: PaymentMethod | string): string {
  if (!payment || payment === 'Cash') return 'Espèces';
  return payment;
}

export function getPaymentRefConfig(payment?: PaymentMethod | string): PaymentRefConfig {
  const norm = normalizePaymentDisplay(payment);
  switch (norm) {
    case 'Chèque':
      return {
        show: true,
        label: 'N° Chèque :',
        placeholder: 'Ex : 0001234',
        required: true,
        errorMessage: 'Veuillez saisir le N° du chèque',
        displayPrefix: 'N° :',
      };
    case 'Traite':
      return {
        show: true,
        label: 'N° Traite :',
        placeholder: 'Ex : 0001234',
        required: true,
        errorMessage: 'Veuillez saisir le N° de la traite',
        displayPrefix: 'N° :',
      };
    case 'Virement':
      return {
        show: true,
        label: 'Réf Virement :',
        placeholder: 'Optionnel',
        required: false,
        errorMessage: '',
        displayPrefix: 'Réf :',
      };
    case 'Carte':
      return {
        show: true,
        label: 'N° Autorisation :',
        placeholder: 'Optionnel',
        required: false,
        errorMessage: '',
        displayPrefix: 'N° :',
      };
    case 'Espèces':
    default:
      return {
        show: false,
        label: '',
        placeholder: '',
        required: false,
        errorMessage: '',
        displayPrefix: '',
      };
  }
}

export function validatePaymentRef(
  payment?: PaymentMethod | string,
  ref?: string
): string | null {
  const cfg = getPaymentRefConfig(payment);
  if (cfg.required && !(ref || '').trim()) {
    return cfg.errorMessage;
  }
  return null;
}

export function cleanPaymentRef(
  payment?: PaymentMethod | string,
  ref?: string
): string | undefined {
  const cfg = getPaymentRefConfig(payment);
  if (!cfg.show) return undefined;
  const trimmed = (ref || '').trim();
  return trimmed || undefined;
}

export function formatPaymentWithRef(
  payment?: PaymentMethod | string,
  ref?: string,
  variant: 'invoice' | 'list' = 'list'
): string {
  const label = normalizePaymentDisplay(payment);
  const trimmedRef = (ref || '').trim();
  const cfg = getPaymentRefConfig(label);
  if (!cfg.show || !trimmedRef) return label;
  if (variant === 'invoice') {
    return `${label} - ${cfg.displayPrefix} ${trimmedRef}`;
  }
  return `${label} - ${label === 'Virement' ? 'Réf' : 'N°'} ${trimmedRef}`;
}
