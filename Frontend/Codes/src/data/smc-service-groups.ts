/**
 * Citizen-facing service families for the SMC Head Office prototype.
 * Each family groups official source departments without changing the stable
 * service slugs/API references used by the queue adapters.
 */
export interface SMCServiceGroup {
  id: string;
  slug: string;
  name: string;
  shortDescription: string;
  departmentIds: string[];
}

export const smcServiceGroups: SMCServiceGroup[] = [
  {
    id: 'registration-records',
    slug: 'registration-records',
    name: 'Birth & Death Registration',
    shortDescription: 'Birth and death registration assistance, certificate services, record searches and correction requests handled through the SMC Head Office.',
    departmentIds: ['birth-death-registration'],
  },
  {
    id: 'property-tax-assessment',
    slug: 'property-tax-assessment',
    name: 'Property Tax & Assessment',
    shortDescription: 'Property-tax enquiries, holding records, mutation, new holding applications and assessment-related assistance.',
    departmentIds: ['tax-department', 'assessment-and-mutation'],
  },
  {
    id: 'licences-building',
    slug: 'licences-building',
    name: 'Trade Licences & Building Services',
    shortDescription: 'Trade licence enquiries and renewals, building-plan assistance, site approval and related construction guidance.',
    departmentIds: ['trade-license', 'building-department'],
  },
  {
    id: 'certificates-welfare',
    slug: 'certificates-welfare',
    name: 'Certificates & Social Welfare',
    shortDescription: 'Residential, income and no-objection certificate assistance alongside pension and social-welfare scheme enquiries.',
    departmentIds: ['general-department', 'upe-department'],
  },
  {
    id: 'municipal-utilities-revenue',
    slug: 'municipal-utilities-revenue',
    name: 'Water, Markets & Municipal Revenue',
    shortDescription: 'Water-connection guidance, municipal market matters, fee-payment assistance, guesthouse enquiries and related Head Office information.',
    departmentIds: [
      'water-supply-department',
      'public-works-department',
      'market-department',
      'cash-department',
      'guesthouse-booking-cell',
    ],
  },
];
