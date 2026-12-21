import { Routes } from '@angular/router';

/** Proceso del taller en el módulo de presupuesto: «Modificación de la APM» (documentos y la solicitud). */
export const PRESUPUESTO_ROUTES: Routes = [
  {
    path: 'procesos/modificacion-apm',
    loadComponent: () =>
      import('./modificacion-apm/pages/documents/modificacion-apm-documents.component').then(
        (m) => m.ModificacionApmDocumentsComponent,
      ),
  },
  {
    path: 'procesos/modificacion-apm/solicitud',
    loadComponent: () =>
      import('./modificacion-apm/pages/solicitud/modificacion-apm-request.component').then(
        (m) => m.ModificacionApmRequestComponent,
      ),
  },
  {
    path: 'procesos/modificacion-apm/solicitud/:id',
    loadComponent: () =>
      import('./modificacion-apm/pages/solicitud/modificacion-apm-request.component').then(
        (m) => m.ModificacionApmRequestComponent,
      ),
  },
];
