import { z } from "zod";

/**
 * The intake questions (spec 6.4, revised from the owner's review), in English and Spanish.
 * The form's job is to gather enough about the business to build and tailor its website.
 * One definition drives the public form, the staff Intake tab and the completeness score.
 * Answers are client content: untrusted text, only ever rendered as text.
 */
export type Lang = "en" | "es";
type L = Record<Lang, string>;

export type IntakeField =
  | { key: string; kind: "text" | "email" | "tel" | "url"; label: L; hint?: L; max: number; counts?: boolean; autoComplete?: string }
  | { key: string; kind: "textarea"; label: L; hint?: L; max: number; counts?: boolean }
  | { key: string; kind: "choice"; label: L; hint?: L; options: { value: string; label: L }[]; counts?: boolean }
  | { key: string; kind: "check"; label: L; counts?: boolean };

export type IntakeSection = { id: string; title: L; intro?: L; fields: IntakeField[]; uploads?: "logo" | "photo" };

const t = (en: string, es: string): L => ({ en, es });

/** A one-line box for a link: shown as such in the form, with a https:// placeholder. */
const link = (key: string, label: L, hint?: L): IntakeField => ({ key, kind: "url", max: 500, label, hint });
const pasteLink = t("Paste the full link.", "Pega el enlace completo.");

export const SECTIONS: IntakeSection[] = [
  {
    id: "business",
    title: t("Your business", "Tu negocio"),
    fields: [
      {
        key: "what_we_do",
        kind: "textarea",
        max: 1500,
        counts: true,
        label: t("What exactly do you do, in your own words?", "¿Qué hacéis exactamente, con vuestras palabras?"),
        hint: t("What you sell or offer, where and when, and what makes you different.", "Qué vendéis u ofrecéis, dónde y cuándo, y qué os hace diferentes."),
      },
      {
        key: "mission",
        kind: "textarea",
        max: 1000,
        counts: true,
        label: t("What is your purpose or mission?", "¿Cuál es vuestro propósito o misión?"),
        hint: t("Why the business exists, and what you want customers to feel or remember.", "Por qué existe el negocio y qué queréis que los clientes sientan o recuerden."),
      },
      {
        key: "refuse",
        kind: "textarea",
        max: 800,
        counts: true,
        label: t("What don't you offer, or don't want to be known for?", "¿Qué no ofrecéis, o por qué no queréis que se os conozca?"),
        hint: t(
          "Products, services or kinds of customer you turn away, so the website doesn't attract the wrong enquiries. For example: “no catering for private events”.",
          "Productos, servicios o tipos de cliente que rechazáis, para que la web no atraiga consultas equivocadas. Por ejemplo: «no hacemos catering para eventos privados».",
        ),
      },
    ],
  },
  {
    id: "customers",
    title: t("Your customers", "Vuestros clientes"),
    intro: t("Who the website needs to attract.", "A quién tiene que atraer la web."),
    fields: [
      {
        key: "customer_types",
        kind: "textarea",
        max: 1500,
        counts: true,
        label: t("Who are your customers?", "¿Quiénes son vuestros clientes?"),
        hint: t(
          "Locals or tourists, age range, families, businesses, students, night-out crowds… and where they come from.",
          "Locales o turistas, edades, familias, empresas, estudiantes, gente de fiesta… y de dónde vienen.",
        ),
      },
      {
        key: "best_customer",
        kind: "textarea",
        max: 1500,
        counts: true,
        label: t("Describe your average or ideal customer", "Describe a vuestro cliente medio o ideal"),
        hint: t("Who they are, what they want and why they choose you. This is who the website will speak to.", "Quién es, qué busca y por qué os elige. Es a quien hablará la web."),
      },
      {
        key: "site_languages",
        kind: "text",
        max: 200,
        counts: true,
        label: t("Which languages should the website be in?", "¿En qué idiomas debe estar la web?"),
        hint: t("For example Spanish and English.", "Por ejemplo español e inglés."),
      },
    ],
  },
  {
    id: "website",
    title: t("Your website", "Vuestra web"),
    fields: [
      {
        key: "site_purpose",
        kind: "choice",
        counts: true,
        label: t("What is the main purpose of the website?", "¿Cuál es el objetivo principal de la web?"),
        options: [
          { value: "inform", label: t("Show who we are and how to find us", "Mostrar quiénes somos y cómo encontrarnos") },
          { value: "enquiries", label: t("Get enquiries, calls or bookings", "Conseguir consultas, llamadas o reservas") },
          { value: "sell", label: t("Sell products or services online", "Vender productos o servicios online") },
          { value: "drop", label: t("Launch a limited-edition product or exclusive drop", "Lanzar un producto de edición limitada o un drop exclusivo") },
          { value: "listings", label: t("List properties or other listings", "Publicar inmuebles u otros anuncios") },
          { value: "portfolio", label: t("Show our work (portfolio)", "Mostrar nuestro trabajo (portfolio)") },
          { value: "other", label: t("Something else (tell us below)", "Otra cosa (cuéntanoslo abajo)") },
        ],
      },
      {
        key: "site_goal",
        kind: "textarea",
        max: 800,
        counts: true,
        label: t("What should a visitor do on the website?", "¿Qué debe hacer un visitante en la web?"),
        hint: t("Call you, book, order, find your location, buy… If you chose “something else”, tell us here.", "Llamaros, reservar, pedir, encontrar dónde estáis, comprar… Si elegiste «otra cosa», cuéntanoslo aquí."),
      },
      {
        key: "pages_needed",
        kind: "textarea",
        max: 800,
        label: t("Pages you already know you need", "Páginas que ya sabéis que necesitáis"),
        hint: t("Optional. For example a menu, a gallery or an events page.", "Opcional. Por ejemplo una carta, una galería o una página de eventos."),
      },
      link("liked_site_1", t("A website you like (1)", "Una web que os guste (1)"), pasteLink),
      link("liked_site_2", t("A website you like (2)", "Una web que os guste (2)")),
      link("liked_site_3", t("A website you like (3)", "Una web que os guste (3)")),
      {
        key: "liked_sites_why",
        kind: "textarea",
        max: 800,
        label: t("What do you like about those websites?", "¿Qué os gusta de esas webs?"),
      },
      link("competitor_site_1", t("A competitor's website (1)", "La web de un competidor (1)"), pasteLink),
      link("competitor_site_2", t("A competitor's website (2)", "La web de un competidor (2)")),
    ],
  },
  {
    id: "brand",
    title: t("Your brand", "Vuestra marca"),
    uploads: "logo",
    fields: [
      {
        key: "visual_identity",
        kind: "textarea",
        max: 1000,
        counts: true,
        label: t("How would you describe your visual identity?", "¿Cómo describiríais vuestra identidad visual?"),
        hint: t(
          "The look and mood you want: bold, playful, premium, street, rustic… Tell us what you already use (signage, menus, vehicle, social media) and anything to avoid.",
          "El estilo y ambiente que queréis: atrevido, divertido, premium, urbano, rústico… Contadnos qué usáis ya (rótulos, cartas, vehículo, redes sociales) y qué evitar.",
        ),
      },
      { key: "brand_colours", kind: "text", max: 200, label: t("Brand colours, if you know them", "Colores de marca, si los sabéis") },
    ],
  },
  {
    id: "contact",
    title: t("Contact, hours and social media", "Contacto, horario y redes sociales"),
    fields: [
      { key: "service_area", kind: "text", max: 300, counts: true, label: t("Where do you operate?", "¿Dónde trabajáis?"), hint: t("Towns, areas or the spots where customers find you.", "Pueblos, zonas o los sitios donde os encuentran los clientes.") },
      { key: "opening_hours", kind: "textarea", max: 500, counts: true, label: t("Opening hours", "Horario de apertura") },
      { key: "phone", kind: "tel", max: 32, counts: true, autoComplete: "tel", label: t("Phone", "Teléfono") },
      { key: "whatsapp", kind: "tel", max: 32, label: t("WhatsApp number", "Número de WhatsApp") },
      { key: "email", kind: "email", max: 254, counts: true, autoComplete: "email", label: t("Email", "Email") },
      { key: "address", kind: "textarea", max: 400, label: t("Address, if you have premises", "Dirección, si tenéis local") },
      link("instagram", t("Instagram link", "Enlace de Instagram")),
      link("facebook", t("Facebook link", "Enlace de Facebook")),
      link("tiktok", t("TikTok link", "Enlace de TikTok")),
      link("google_profile", t("Google Maps profile link", "Enlace de vuestro perfil de Google Maps"), t("Where customers find you and leave reviews.", "Donde os encuentran y os dejan reseñas.")),
    ],
  },
  {
    id: "photos",
    title: t("Real photos", "Fotos reales"),
    intro: t(
      "10 to 15 real photos: your products or finished work, your team, your premises or vehicle. We compress them on your phone before upload.",
      "Entre 10 y 15 fotos reales: vuestros productos o trabajos terminados, el equipo, el local o el vehículo. Las comprimimos en tu móvil antes de subirlas.",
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
    id: "domain",
    title: t("Domain and email", "Dominio y email"),
    fields: [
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
