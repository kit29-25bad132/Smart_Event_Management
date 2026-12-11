import { SAMPLE_VENUES, SampleVenue } from "@/lib/venues-sample";

// INTEGRATION POINT: replace the body with a call to the backend venues API once it returns city,
// address, coordinates, type, price, rating and facilities.
export async function listVenues(): Promise<SampleVenue[]> {
  return SAMPLE_VENUES;
}
