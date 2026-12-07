export function isMarketplaceStaffPreviewAllowed(
  authenticated: boolean,
  staffCheckSucceeded: boolean,
  isStaff: boolean,
): boolean {
  return authenticated && staffCheckSucceeded && isStaff;
}
