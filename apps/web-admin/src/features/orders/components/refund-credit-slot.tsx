/** FLOW's form must re-read the source and its live delegation before enabling a credit action. */
export interface RefundCreditConfirmationProps {
  readonly orderCode: string;
  readonly orderId: string;
  readonly paymentId: string;
  readonly decisionId: string;
  readonly refundId: string;
}

export { RefundCreditConfirmation as RefundCreditSlot } from "./refund-credit-confirmation";
