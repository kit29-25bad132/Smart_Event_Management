// SAMPLE DATA for the venue screens. Replace with real venues (city, address, coordinates, price, rating) from the backend later.
export type VenueType = "Auditorium" | "Conference hall" | "Convention centre" | "Open ground" | "Hotel hall";
export type SampleVenue = { id: string; name: string; city: string; address: string; type: VenueType; capacity: number; priceFrom: number; rating: number; reviews: number; facilities: string[]; parking: string; accessibility: string; lat: number; lng: number };

export const CITIES: Record<string, [number, number]> = { Chennai: [13.0827, 80.2707], Bengaluru: [12.9716, 77.5946], Hyderabad: [17.385, 78.4867], Mumbai: [19.076, 72.8777], Delhi: [28.6139, 77.209], Coimbatore: [11.0168, 76.9558] };
const T: [string, VenueType, number, number, number, number, string[], string, string, number, number][] = [
  ["Bay View Convention Centre", "Convention centre", 1500, 180000, 4.6, 312, ["Air conditioning", "Wi-Fi", "Stage and AV", "Catering"], "Parking for 300 cars", "Step-free entry and lifts", 0.012, 0.018],
  ["Tech Park Auditorium", "Auditorium", 450, 65000, 4.4, 158, ["Air conditioning", "Projector", "Green room"], "Parking for 120 cars", "Wheelchair ramps", -0.02, -0.01],
];
const U: [string, VenueType, number, number, number, number, string[], string, string][] = [
  ["Garden Hall", "Hotel hall", 250, 45000, 4.3, 96, ["Air conditioning", "Catering", "Wi-Fi"], "Valet parking", "Step-free entry"],
  ["Central Sports Ground", "Open ground", 3000, 90000, 4.1, 64, ["Floodlights", "Seating stands", "Changing rooms"], "Parking for 500 vehicles", "Accessible seating"],
];
export const SAMPLE_VENUES: SampleVenue[] = Object.entries(CITIES).flatMap(([city, [lat, lng]], i) => [
  ...T.map((t, k) => ({ id: `${city}-${k}`, name: `${city} ${t[0]}`, city, address: `Sample address ${k + 1}, ${city}`, type: t[1], capacity: t[2], priceFrom: t[3], rating: t[4], reviews: t[5], facilities: t[6], parking: t[7], accessibility: t[8], lat: lat + t[9], lng: lng + t[10] })),
  ...(i < 3 ? U.map((u, k) => ({ id: `${city}-u${k}`, name: `${city} ${u[0]}`, city, address: `Sample address ${k + 3}, ${city}`, type: u[1], capacity: u[2], priceFrom: u[3], rating: u[4], reviews: u[5], facilities: u[6], parking: u[7], accessibility: u[8], lat: lat + (k ? 0.03 : -0.025), lng: lng + (k ? -0.02 : 0.025) })) : []),
]);
