export const fixture = (name: string) => Deno.readTextFile(new URL(name, import.meta.url));
