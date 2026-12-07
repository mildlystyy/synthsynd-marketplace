const numericIdentifier = String.raw`(?:0|[1-9]\d*)`;
const prereleaseIdentifier = String.raw`(?:${numericIdentifier}|[0-9A-Za-z\x2d]*[A-Za-z\x2d][0-9A-Za-z\x2d]*)`;
const buildIdentifier = String.raw`[0-9A-Za-z\x2d]+`;

/** HTML input pattern (the browser applies a full-value match automatically). */
export const SEMVER_PATTERN = String.raw`${numericIdentifier}\.${numericIdentifier}\.${numericIdentifier}(?:-${prereleaseIdentifier}(?:\.${prereleaseIdentifier})*)?(?:\+${buildIdentifier}(?:\.${buildIdentifier})*)?`;

const semverExpression = new RegExp(`^(?:${SEMVER_PATTERN})$`, "u");

/** Validate a complete SemVer 2.0.0 version, including prerelease/build identifiers. */
export function isValidSemver(value: string): boolean {
  return semverExpression.test(value);
}
