export function getDepartmentIllustration(departmentName: string): string {
  const value = departmentName.toLowerCase();
  if (/birth|death|general|registration|certificate/.test(value)) return '/illustrations/smc-registry.svg';
  if (/tax|assessment|mutation|revenue/.test(value)) return '/illustrations/smc-tax.svg';
  if (/trade|licen/.test(value)) return '/illustrations/smc-licence.svg';
  if (/water/.test(value)) return '/illustrations/smc-water.svg';
  if (/building|engineering|public works|pwd/.test(value)) return '/illustrations/smc-building.svg';
  if (/health|hospital|medical/.test(value)) return '/illustrations/smc-health.svg';
  if (/conservancy|environment|sanitation|solid waste/.test(value)) return '/illustrations/smc-clean.svg';
  return '/illustrations/smc-community.svg';
}
