/** Countries offered in the inquiry form (ISO 3166-1 alpha-2 code, English name). */
export const INQUIRY_COUNTRIES = [
  ["AT", "Austria"],
  ["BA", "Bosnia and Herzegovina"],
  ["HR", "Croatia"],
  ["CZ", "Czechia"],
  ["FR", "France"],
  ["DE", "Germany"],
  ["IT", "Italy"],
  ["ME", "Montenegro"],
  ["NL", "Netherlands"],
  ["PL", "Poland"],
  ["RS", "Serbia"],
  ["SI", "Slovenia"],
  ["ES", "Spain"],
  ["CH", "Switzerland"],
  ["GB", "United Kingdom"],
  ["US", "United States"],
  ["OTHER", "Other"],
] as const;

export function countryName(code: string): string {
  return INQUIRY_COUNTRIES.find(([c]) => c === code)?.[1] ?? code;
}
