// The compensation table exactly as app/tools.py defines ACTION_SPECS (null means no compensation).
export const ACTION_SPECS_FROM_CODE: Record<string, string | null> = {
  validate_claim: null,
  reserve_funds: 'release_funds',
  issue_refund: 'reverse_refund',
  notify_customer: 'send_correction_notice',
};
