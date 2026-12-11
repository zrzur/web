/**
 * Three different word positions (0..11) to check after the 12 recovery
 * words were shown, in order
 * @param random Three random numbers
 */
export function confirmPositions(random: ArrayLike<number>): number[] {
  const left = Array.from({ length: 12 }, (_, i) => i);
  const picked: number[] = [];
  for (let i = 0; i < 3; i++) {
    picked.push(left.splice(random[i] % left.length, 1)[0]);
  }
  return picked.sort((a, b) => a - b);
}
