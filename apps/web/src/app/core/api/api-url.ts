import { InjectionToken } from '@angular/core';
import { environment } from '../../../environments/environment';

/**
 * Base URL of the NestJS API ('' = no server available, e.g. on Netlify until the API is hosted).
 * An InjectionToken, so tests and other environments can provide a different URL.
 */
export const API_URL = new InjectionToken<string>('API_URL', {
  providedIn: 'root',
  factory: () => environment.apiUrl,
});
