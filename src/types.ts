// Titik koordinat dan batas viewport dipakai oleh peta serta pemanggilan API.
export type LatLng = [number, number];
export type Bounds = { south: number, west: number, north: number, east: number};

// Bentuk data pesawat mengikuti field yang dikirim endpoint /api/planes.
export type Plane = {
    id: string; callsign: string | null; country: string | null;
    lat: number; lon: number; alt: number | null; geo_alt: number | null;
    on_ground: boolean; speed: number | null; heading: number | null; vrate: number | null;
    seen?: number | null;
};

// Bentuk data kapal dibuat opsional untuk field AIS yang terkadang tidak tersedia.
export type Ship = {
    mmsi: number; name?: string | null; type?: string | null;
    lat: number; lon: number; sog?: number | null; cog?: number | null;
    heading?: number | null; nav_status?: number | null; seen?: number | string | null;
};

// Foto dipisah dari data posisi karena layanan foto diminta hanya saat pesawat dipilih.
export type PlanePhoto = {
    image: string;
    link: string | null;
    photographer: string | null;
    source: string;
};

// Airport dan FlightRoute adalah bentuk ringkas yang dipakai panel untuk asal-tujuan penerbangan.
export type Airport = {
    iata: string | null;
    icao: string | null;
    name: string | null;
    city: string | null;
    country: string | null;
    lat: number;
    lon: number;
}

export type FlightRoute = {
    callsign: string;
    airline: { name: string | null; iata: string | null; icao: string | null } | null;
    origin: Airport | null;
    destination: Airport | null;
};