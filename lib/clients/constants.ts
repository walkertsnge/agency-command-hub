export const PHOTO_TAGS = ["finished work", "team", "van", "premises"] as const;

export const DOCUMENT_CATEGORIES = [
  { id: "interview_recording", label: "Interview recording" },
  { id: "written_approval", label: "Written approval / sign-off" },
  { id: "contract", label: "Contract" },
  { id: "partnership_agreement", label: "Partnership or referral agreement" },
  { id: "proposal", label: "Proposal" },
  { id: "factura", label: "Factura" },
  { id: "domain_record", label: "Domain / registrar record" },
  { id: "dns_snapshot", label: "DNS snapshot (MX before changes)" },
  { id: "testimonial", label: "Testimonial" },
  { id: "screenshot", label: "Screenshot" },
  { id: "other", label: "Other" },
] as const;
export type DocumentCategory = (typeof DOCUMENT_CATEGORIES)[number]["id"];
export const DOCUMENT_CATEGORY_IDS = DOCUMENT_CATEGORIES.map((c) => c.id) as [DocumentCategory, ...DocumentCategory[]];
