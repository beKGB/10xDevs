/**
 * Kategorie „rodzaju sprawy" — przepisane wprost z FR-002 w context/foundation/prd.md.
 * Jedyne źródło prawdy dla formularza zgłoszenia i panelu księdza.
 *
 * `id` trafia do kolumny `submissions.category_id` i jest stabilnym kontraktem —
 * zmiana identyfikatora unieważnia istniejące zgłoszenia. Etykiety można zmieniać swobodnie.
 */

export interface SubmissionCategory {
  id: string;
  label: string;
  hint?: string;
}

export interface SubmissionCategoryGroup {
  id: string;
  label: string;
  categories: SubmissionCategory[];
}

export const CATEGORY_GROUPS: SubmissionCategoryGroup[] = [
  {
    id: "sakramentalne",
    label: "Sprawy sakramentalne i duchowe",
    categories: [
      { id: "spowiedz", label: "Spowiedź święta", hint: "W konfesjonale lub po umówieniu na dłuższą rozmowę" },
      { id: "kierownictwo-duchowe", label: "Kierownictwo duchowe", hint: "Regularne rozmowy o rozwoju wiary" },
      {
        id: "sakrament-chorych",
        label: "Prośba o Sakrament Chorych",
        hint: "Wizyta domowa lub szpitalna u osoby ciężko chorej",
      },
      {
        id: "modlitwa-blogoslawienstwo",
        label: "Modlitwa lub błogosławieństwo",
        hint: "Poświęcenie przedmiotów kultu, błogosławieństwo domu, kolęda",
      },
    ],
  },
  {
    id: "kancelaryjne",
    label: "Sprawy kancelaryjne",
    categories: [
      { id: "intencje-mszalne", label: "Intencje mszalne", hint: "Zamówienie mszy świętej w konkretnej intencji" },
      {
        id: "formalnosci-przedmalzenskie",
        label: "Formalności przedmałżeńskie",
        hint: "Protokół przedślubny, dokumenty z USC, zapowiedzi",
      },
      {
        id: "chrzest-dziecka",
        label: "Zgłoszenie chrztu dziecka",
        hint: "Akt urodzenia, wybór chrzestnych, spisanie aktu chrztu",
      },
      { id: "pogrzeb", label: "Pogrzeb katolicki", hint: "Zgłoszenie zgonu, termin mszy i pochówku, akt zgonu z USC" },
      {
        id: "zaswiadczenia",
        label: "Wydanie zaświadczenia",
        hint: "Świadectwo chrztu, zaświadczenie dla chrzestnych lub świadków bierzmowania",
      },
    ],
  },
  {
    id: "poradnictwo",
    label: "Poradnictwo i rozmowy wspierające",
    categories: [
      { id: "kryzys-malzenski", label: "Rozmowa w kryzysie małżeńskim lub rodzinnym" },
      { id: "wsparcie-w-zalobie", label: "Wsparcie w żałobie po stracie bliskiej osoby" },
      { id: "poradnictwo-moralne", label: "Poradnictwo bioetyczne lub moralne" },
    ],
  },
  {
    id: "administracyjne",
    label: "Sprawy administracyjne i społeczne",
    categories: [
      {
        id: "grupy-parafialne",
        label: "Działalność w grupach parafialnych",
        hint: "Oaza, caritas, chór, rada parafialna, ministranci",
      },
      {
        id: "sprawy-charytatywne",
        label: "Sprawy charytatywne",
        hint: "Prośba o pomoc materialną lub chęć wsparcia takich akcji",
      },
    ],
  },
];

/** Płaska lista identyfikatorów — walidacja wejścia i wyszukiwanie etykiet. */
export const CATEGORY_IDS: string[] = CATEGORY_GROUPS.flatMap((group) => group.categories.map((c) => c.id));

export function findCategoryLabel(categoryId: string): string | undefined {
  for (const group of CATEGORY_GROUPS) {
    const match = group.categories.find((c) => c.id === categoryId);
    if (match) return `${group.label} — ${match.label}`;
  }
  return undefined;
}
