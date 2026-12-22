import { provideHttpClient, withFetch } from '@angular/common/http';
import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { definePreset } from '@primeuix/themes';
import Aura from '@primeuix/themes/aura';
import { providePrimeNG } from 'primeng/config';
import { routes } from './app.routes';

const pastel = definePreset(Aura, {
  semantic: {
    primary: {
      50: '#fdf5f6', 100: '#fbe8ea', 200: '#f8dcdf', 300: '#f3c6cb', 400: '#eeb0b6', 500: '#e8959f',
      600: '#d5747f', 700: '#b5616e', 800: '#8a4a58', 900: '#5f2f3b', 950: '#3d1d26',
    },
  },
});

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes, withComponentInputBinding()),
    provideHttpClient(withFetch()),
    providePrimeNG({
      theme: {
        preset: pastel,
        options: {
          darkModeSelector: false,
          cssLayer: { name: 'primeng', order: 'tailwind-base, primeng, tailwind-utilities' },
        },
      },
    }),
  ],
};
