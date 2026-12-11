import { describe, expect, it } from 'vite-plus/test';
import { vueErrors } from './vue-errors.ts';

describe('vueErrors', () => {
  it('throws the first error kept, once', () => {
    const errors = vueErrors();
    const first = new Error('first');
    errors.keep(first);
    errors.keep(new Error('second'));
    expect(() => errors.check()).toThrow(first);
    expect(() => errors.check()).not.toThrow();
  });

  it('throws nothing when Vue gave it no error', () => {
    expect(() => vueErrors().check()).not.toThrow();
  });
});
