declare module '*src/domain/macro/macro-read.js' {
  export function sahmGap<T extends string>(
    observations: readonly { date: T; value: number }[],
  ): { date: T; value: number; avg3: number; low: number } | null;
}
