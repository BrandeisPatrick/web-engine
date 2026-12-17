/**
 * Hand an exclusively owned typed array back before the next collection.
 * Every view of its buffer becomes empty. Without transfer, leave it to GC.
 */
export function releaseArray(a) {
  const b = a && a.buffer;
  if (b && b.transfer && !b.detached) b.transfer(0);
}
