import type { CreateDocumentProcessOption } from '../../../../shared/components/create-document/create-document.component';
import { NOMBRE_DOCUMENTO, TIPO_ACCION_LABEL } from '../models/modificacion-apm.model';

/** Rutas e ids del proceso «Modificación de la APM». Los ids existen en `DEFAULT_PROCESS_TREE`. */
export const PROCESS_ROUTE = '/procesos/modificacion-apm';
export const REQUEST_SEGMENT = 'solicitud';
export const REQUEST_ROUTE = `${PROCESS_ROUTE}/${REQUEST_SEGMENT}`;

/** Código del proceso en el catálogo de tipos de documento (lo usa el panel «Crear» del shell). */
export const PROCESS_CODIGO = 'modificacion-apm';
export const PROCESS_LABEL = 'Modificación de la APM';

/** Hoja «Documentos y registros» del árbol de procesos: arma las migas de pan. */
export const PROCESS_ID = 'modificacion-apm-documentos';
/** Hoja «Consultas» del árbol de procesos. */
export const CONSULTAS_PROCESS_ID = 'modificacion-apm-consultas';

/** Opción del panel «Crear documento» (shell y pestaña Documentos). */
export const CREATE_DOCUMENT_OPTIONS: CreateDocumentProcessOption[] = [
  {
    id: PROCESS_CODIGO,
    label: PROCESS_LABEL,
    route: REQUEST_ROUTE,
    documents: [NOMBRE_DOCUMENTO],
    documentOptions: [{ label: NOMBRE_DOCUMENTO, route: REQUEST_ROUTE, actionTypes: [TIPO_ACCION_LABEL] }],
    actionTypes: [TIPO_ACCION_LABEL],
  },
];
