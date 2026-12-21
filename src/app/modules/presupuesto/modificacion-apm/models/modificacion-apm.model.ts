/**
 * Proceso del taller: «Modificación de la APM» (Asignación Presupuestaria Multianual).
 *
 * Una solicitud (documento SRMA) propone una modificación de la APM. El creador la graba y la verifica; el aprobador
 * la aprueba, la observa o la rechaza. A diferencia del proceso de ejemplo de cuentas bancarias, la solicitud no
 * produce un «registro» aparte: el documento SRMA es el entregable. Por eso solo captura su justificación y el
 * sustento (campos básicos sobre la plantilla `siaf-solicitude-page-layout`).
 */

/** Código del documento en el catálogo de documentos. */
export const CODIGO_DOCUMENTO = 'SRMA';
export const NOMBRE_DOCUMENTO = 'Solicitud de modificación de la APM';

/** Único tipo de acción del proceso. En el backend simulado viaja en minúscula y sin tilde (`modificacion`). */
export const TIPO_ACCION = 'modificacion';
export const TIPO_ACCION_LABEL = 'Modificación';
