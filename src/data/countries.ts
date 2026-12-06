export interface CountryOption {
  name: string;
  code: string;
  region: string;
}

export const COUNTRIES: CountryOption[] = [
  { name: 'Kenya', code: 'KE', region: 'Africa' },
  { name: 'Nigeria', code: 'NG', region: 'Africa' },
  { name: 'South Africa', code: 'ZA', region: 'Africa' },
  { name: 'Ghana', code: 'GH', region: 'Africa' },
  { name: 'Egypt', code: 'EG', region: 'Africa' },
  { name: 'Morocco', code: 'MA', region: 'Africa' },
  { name: 'Tanzania', code: 'TZ', region: 'Africa' },
  { name: 'Uganda', code: 'UG', region: 'Africa' },
  { name: 'Rwanda', code: 'RW', region: 'Africa' },
  { name: 'Ethiopia', code: 'ET', region: 'Africa' },
  { name: 'Cameroon', code: 'CM', region: 'Africa' },
  { name: 'Senegal', code: 'SN', region: 'Africa' },
  { name: 'Ivory Coast', code: 'CI', region: 'Africa' },
  { name: 'Algeria', code: 'DZ', region: 'Africa' },
  { name: 'Tunisia', code: 'TN', region: 'Africa' },
  { name: 'United Kingdom', code: 'GB', region: 'Europe' },
  { name: 'Spain', code: 'ES', region: 'Europe' },
  { name: 'France', code: 'FR', region: 'Europe' },
  { name: 'Germany', code: 'DE', region: 'Europe' },
  { name: 'Italy', code: 'IT', region: 'Europe' },
  { name: 'Portugal', code: 'PT', region: 'Europe' },
  { name: 'Netherlands', code: 'NL', region: 'Europe' },
  { name: 'Belgium', code: 'BE', region: 'Europe' },
  { name: 'Switzerland', code: 'CH', region: 'Europe' },
  { name: 'Poland', code: 'PL', region: 'Europe' },
  { name: 'Sweden', code: 'SE', region: 'Europe' },
  { name: 'Norway', code: 'NO', region: 'Europe' },
  { name: 'Denmark', code: 'DK', region: 'Europe' },
  { name: 'Turkey', code: 'TR', region: 'Europe' },
  { name: 'Croatia', code: 'HR', region: 'Europe' },
  { name: 'Brazil', code: 'BR', region: 'Americas' },
  { name: 'Argentina', code: 'AR', region: 'Americas' },
  { name: 'United States', code: 'US', region: 'Americas' },
  { name: 'Canada', code: 'CA', region: 'Americas' },
  { name: 'Mexico', code: 'MX', region: 'Americas' },
  { name: 'Colombia', code: 'CO', region: 'Americas' },
  { name: 'Uruguay', code: 'UY', region: 'Americas' },
  { name: 'Chile', code: 'CL', region: 'Americas' },
  { name: 'Japan', code: 'JP', region: 'Asia' },
  { name: 'South Korea', code: 'KR', region: 'Asia' },
  { name: 'India', code: 'IN', region: 'Asia' },
  { name: 'Indonesia', code: 'ID', region: 'Asia' },
  { name: 'Malaysia', code: 'MY', region: 'Asia' },
  { name: 'Thailand', code: 'TH', region: 'Asia' },
  { name: 'Vietnam', code: 'VN', region: 'Asia' },
  { name: 'Saudi Arabia', code: 'SA', region: 'Middle East' },
  { name: 'United Arab Emirates', code: 'AE', region: 'Middle East' },
  { name: 'Qatar', code: 'QA', region: 'Middle East' },
  { name: 'Australia', code: 'AU', region: 'Oceania' },
  { name: 'New Zealand', code: 'NZ', region: 'Oceania' },
  { name: 'Other', code: 'INT', region: 'International' },
];

const COUNTRY_BY_NAME = new Map<string, CountryOption>(
  COUNTRIES.map((c) => [c.name.toLowerCase(), c])
);

export function findCountryOption(name: string): CountryOption | undefined {
  return COUNTRY_BY_NAME.get(name.trim().toLowerCase());
}
