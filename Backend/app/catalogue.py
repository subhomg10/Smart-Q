"""Small, server-owned SMC Head Office queue catalogue.

The slugs mirror the frontend's verified catalogue so the UI can enrich these
records with its department descriptions and illustrations. Only services with
Head Office queue support are seeded as active queue services.
"""

SERVICES = [
    ("birth-certificate", "Birth Certificate Issue Assistance", "BD"),
    ("death-certificate", "Death Certificate Issue Assistance", "DT"),
    ("birth-death-record-search", "Birth / Death Record Search", "BS"),
    ("certificate-correction", "Certificate Detail Correction", "CC"),
    ("property-tax", "Property Tax Demand & Arrears Enquiry", "TX"),
    ("holding-tax-record", "Holding / Property-Tax Record Assistance", "HT"),
    ("holding-mutation", "Holding Mutation Assistance", "HM"),
    ("new-holding", "New Holding Application Assistance", "NH"),
    ("holding-record-correction", "Holding Record Correction", "HC"),
    ("trade-license-new", "New Trade Licence / Certificate of Enlistment", "TL"),
    ("trade-license-renewal", "Trade Licence Renewal", "TR"),
    ("residential-certificate", "Residential Certificate Enquiry", "RC"),
    ("income-certificate", "Income Certificate Enquiry", "IC"),
    ("no-objection-certificate", "No-Objection Certificate Enquiry", "NC"),
    ("site-approval", "Site Approval Enquiry", "SA"),
    ("building-plan-sanction", "Building Plan Sanction Assistance", "BP"),
    ("water-connection-domestic", "New Domestic Water-Connection Assistance", "WD"),
    ("water-connection-commercial", "Commercial Water-Connection Assistance", "WC"),
    ("pension-enquiry", "Pension Scheme Enquiry / Assistance", "PE"),
    ("social-assistance", "Social Assistance Application Guidance", "SO"),
    ("rupashree-enquiry", "Rupashree Scheme Enquiry", "RU"),
    ("market-rent", "Market Rent Enquiry / Payment Assistance", "MR"),
    ("stall-mutation", "Stall Mutation Enquiry", "SM"),
    ("fee-payment", "Municipal Fee Payment Counter Assistance", "FP"),
    ("guesthouse-booking", "Guesthouse Booking Enquiry", "GH"),
]

HEAD_OFFICE_ID = "head-office"
AVERAGE_SERVICE_MINUTES = 7
