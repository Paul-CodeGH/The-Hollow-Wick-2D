/** Deterministic xorshift32 random-number generator. */
export class Random {
  /** @param {number} seed */
  constructor(seed) {
    this.state = (seed >>> 0) || 0x9e3779b9;
  }

  next() {
    let value = this.state;
    value ^= value << 13;
    value ^= value >>> 17;
    value ^= value << 5;
    this.state = value >>> 0;
    return this.state / 4294967296;
  }

  float(min, max) {
    return min + this.next() * (max - min);
  }

  int(min, max) {
    return Math.floor(this.float(min, max + 1));
  }

  pick(values) {
    return values[Math.floor(this.next() * values.length)];
  }

  shuffle(values) {
    for (let index = values.length - 1; index > 0; index -= 1) {
      const target = this.int(0, index);
      [values[index], values[target]] = [values[target], values[index]];
    }
    return values;
  }

  clone() {
    return new Random(this.state);
  }
}

export function hashSeed(seed, floor) {
  let hash = (seed ^ (floor * 0x85ebca6b)) >>> 0;
  hash = Math.imul(hash ^ (hash >>> 16), 0x7feb352d);
  return (hash ^ (hash >>> 15)) >>> 0;
}
