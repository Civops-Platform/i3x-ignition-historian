// The i3X value shape this adapter returns, copied from the i3X 1.0 wire format so
// the package stands alone. Structural: a host's own VQT type fits.

export interface VQT {
  attributeId: string;
  value: number | string | boolean | null;
  quality: "Good" | "GoodNoData" | "Bad" | "Uncertain";
  timestamp: string;
}
