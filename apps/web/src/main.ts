import { bootstrapApplication } from '@angular/platform-browser';
import { App } from './app/app';
import { appConfig } from './app/app.config';
import { environment } from './environments/environment';

bootstrapApplication(App, appConfig).catch((err) => console.error(err));

// The free Render API sleeps after 15 minutes without visitors and needs about a minute to wake up.
// Wake it as soon as someone opens the site, so it is ready by the time they log in or save.
if (environment.apiUrl) {
  fetch(`${environment.apiUrl}/health`).catch(() => undefined);
}
