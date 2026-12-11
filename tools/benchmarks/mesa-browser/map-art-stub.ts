// The reference scenes contain no map-art records and make no network writes.
export async function watchMapArt() {
  return () => {};
}

export async function requestMapArt() {
  throw new Error("Map-art commands are outside the benchmark fixture");
}
