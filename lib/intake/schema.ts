import { z } from "zod";

/**
 * The intake questions (spec 6.4), in English and Spanish. One definition drives the public
 * form, the staff Intake tab and the completeness score. Answers are client content:
 * untrusted text, only ever rendered as text.
 */
export type Lang = "en" | "es";
type L = Record<Lang, string>;

export type IntakeField =
  | { key: string; kind: "text" | "email" | "tel" | "url"; label: L; hint?: L; max: number; counts?: boolean; autoComplete?: string }
  | { key: string; kind: "textarea"; label: L; hint?: L; max: number; counts?: boolean }
  | { key: string; kind: "choice"; label: L; options: { value: string; label: L }[]; counts?: boolean }
  | { key: string; kind: "check"; label: L; counts?: boolean };

export type IntakeSection = { id: string; title: L; intro?: L; fields: IntakeField[]; uploads?: "logo" | "photo" };

const t = (en: string, es: string): L => ({ en, es });

export const SECTIONS: IntakeSection[] = [
  {
    id: "business",
    title: t("Your business", "Tu negocio"),
    fields: [
      { key: "what_we_do", kind: "textarea", max: 1500, counts: true, label: t("What exactly do you do, in your own words?", "¿Qué hacéis exactamente, con vuestras palabras?") },
      { key: "refuse", kind: "textarea", max: 800, counts: true, label: t("What do you refuse to do?", "¿Qué os negáis a hacer?") },
      { key: "more_job_1", kind: "text", max: 200, counts: true, label: t("Job you want more of (1)", "Trabajo del que queréis más (1)") },
      { key: "more_job_2", kind: "text", max: 200, label: t("Job you want more of (2)", "Trabajo del que queréis más (2)") },
      { key: "more_job_3", kind: "text", max: 200, label: t("Job you want more of (3)", "Trabajo del que queréis más (3)") },
      { key: "fewer_job", kind: "text", max: 200, counts: true, label: t("The one job you want fewer of", "El trabajo del que queréis menos") },
      {
        key: "best_customer",
        kind: "textarea",
        max: 1500,
        counts: true,
        label: t("Your best customer", "Vuestro mejor cliente"),
        hint: t("Describe a specific, recent one: who they were and what you did.", "Describe uno concreto y reciente: quién era y qué hicisteis."),
      },
    ],
  },
  {
    id: "contact",
    title: t("Contact and hours", "Contacto y horario"),
    fields: [
      { key: "service_area", kind: "text", max: 300, counts: true, label: t("Service area", "Zona de servicio"), hint: t("Towns or areas you cover.", "Pueblos o zonas que cubrís.") },
      { key: "opening_hours", kind: "textarea", max: 500, counts: true, label: t("Opening hours", "Horario de apertura") },
      { key: "phone", kind: "tel", max: 32, counts: true, autoComplete: "tel", label: t("Phone", "Teléfono") },
      { key: "whatsapp", kind: "tel", max: 32, label: t("WhatsApp number", "Número de WhatsApp") },
      { key: "email", kind: "email", max: 254, counts: true, autoComplete: "email", label: t("Email", "Email") },
      { key: "address", kind: "textarea", max: 400, label: t("Address, if you have premises", "Dirección, si tenéis local") },
    ],
  },
  {
    id: "photos",
    title: t("Real photos", "Fotos reales"),
    intro: t(
      "10 to 15 real photos: finished work, your team, your van, your premises. We compress them on your phone before upload.",
      "Entre 10 y 15 fotos reales: trabajos terminados, el equipo, la furgoneta, el local. Las comprimimos en tu móvil antes de subirlas.",
    ),
    uploads: "photo",
    fields: [],
  },
  {
    id: "reviews",
    title: t("Reviews", "Reseñas"),
    intro: t("Three customer reviews you are proud of.", "Tres reseñas de clientes de las que estéis orgullosos."),
    fields: [
      { key: "review_1", kind: "textarea", max: 1000, counts: true, label: t("Review 1", "Reseña 1") },
      { key: "review_2", kind: "textarea", max: 1000, label: t("Review 2", "Reseña 2") },
      { key: "review_3", kind: "textarea", max: 1000, label: t("Review 3", "Reseña 3") },
      { key: "review_permission", kind: "check", counts: true, label: t("We have permission to quote these reviews on the website.", "Tenemos permiso para citar estas reseñas en la web.") },
    ],
  },
  {
    id: "legal",
    title: t("Legal details", "Datos legales"),
    intro: t("Needed for the aviso legal on your website.", "Necesarios para el aviso legal de vuestra web."),
    fields: [
      { key: "fiscal_name", kind: "text", max: 200, counts: true, label: t("Fiscal name", "Razón social") },
      { key: "nif", kind: "text", max: 32, counts: true, label: t("NIF / CIF", "NIF / CIF") },
      { key: "registered_address", kind: "textarea", max: 400, counts: true, label: t("Registered address", "Domicilio fiscal") },
    ],
  },
  {
    id: "brand",
    title: t("Brand and website", "Marca y web"),
    uploads: "logo",
    fields: [
      { key: "brand_colours", kind: "text", max: 200, label: t("Brand colours, if you know them", "Colores de marca, si los sabéis") },
      { key: "sites_liked", kind: "textarea", max: 800, label: t("Competitors or websites you like", "Competidores o webs que os gustan") },
      { key: "pages_needed", kind: "textarea", max: 800, counts: true, label: t("Pages you need", "Páginas que necesitáis") },
      { key: "domain", kind: "text", max: 200, label: t("Existing domain", "Dominio actual"), hint: t("For example yourbusiness.es", "Por ejemplo tunegocio.es") },
      { key: "domain_holder", kind: "text", max: 200, counts: true, label: t("Who holds the domain account?", "¿Quién tiene la cuenta del dominio?") },
      {
        key: "email_on_domain",
        kind: "choice",
        counts: true,
        label: t("Does your email run on that domain?", "¿Vuestro email funciona con ese dominio?"),
        options: [
          { value: "yes", label: t("Yes", "Sí") },
          { value: "no", label: t("No", "No") },
          { value: "unsure", label: t("Not sure", "No lo sé") },
        ],
      },
      {
        key: "credentials_via_password_manager",
        kind: "check",
        counts: true,
        label: t(
          "I will share registrar access through the agency's password manager when asked. I will not send passwords here.",
          "Compartiré el acceso al registrador mediante el gestor de contraseñas de la agencia cuando me lo pidan. No enviaré contraseñas aquí.",
        ),
      },
    ],
  },
];

export const FIELDS = SECTIONS.flatMap((s) => s.fields);

export type IntakeData = Record<string, string | boolean>;

/** Keeps only known keys, with the right types and lengths. Anything else is dropped. */
export const intakeDataSchema = z
  .record(z.string(), z.unknown())
  .transform((raw) => {
    const out: IntakeData = {};
    for (const f of FIELDS) {
      const v = raw[f.key];
      if (f.kind === "check") {
        if (v === true) out[f.key] = true;
      } else if (f.kind === "choice") {
        if (typeof v === "string" && f.options.some((o) => o.value === v)) out[f.key] = v;
      } else if (typeof v === "string" && v.trim()) {
        out[f.key] = v.slice(0, f.max);
      }
    }
    return out;
  });

export const MIN_PHOTOS = 10;
export const MAX_PHOTOS = 15;

/** Percentage of the counted questions answered, plus photos (10+) and a logo. */
export function completeness(data: IntakeData, uploads: { photos: number; logos: number }) {
  const counted = FIELDS.filter((f) => f.counts);
  const answered = counted.filter((f) => {
    const v = data[f.key];
    return typeof v === "boolean" ? v : typeof v === "string" && v.trim().length > 0;
  }).length;
  const total = counted.length + 2;
  const done = answered + (uploads.photos >= MIN_PHOTOS ? 1 : 0) + (uploads.logos > 0 ? 1 : 0);
  return Math.round((done / total) * 100);
}
