import { cleanup } from '@testing-library/react';
import { afterEach, vi } from 'vitest';

// The simulated browser lacks a few things that real ones have.
HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
  this.open = true;
};
HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
  this.open = false;
};
window.matchMedia ??= (query: string) =>
  ({
    matches: false,
    media: query,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }) as unknown as MediaQueryList;

vi.mock('../../src/lib/supabase', () => ({ supabase: {} }));

afterEach(() => {
  cleanup();
  localStorage.clear();
});
