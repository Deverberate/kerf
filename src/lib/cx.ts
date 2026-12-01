import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

/** Conditional class names, with conflicting Tailwind utilities resolved. */
export function cx(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}
