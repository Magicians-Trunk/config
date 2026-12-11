/**
 * The test setup of every Nuxt test project (see `createVitestConfig`): an error that a
 * component's setup, render or event handler throws fails its test (see `vueErrors`).
 */
import { config } from '@vue/test-utils';
import { afterEach } from 'vite-plus/test';
import { vueErrors } from './src/vue-errors.ts';

const errors = vueErrors();
config.global.config.errorHandler = errors.keep;

afterEach(() => errors.check());
